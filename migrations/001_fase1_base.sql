-- Fase 1: contas, progresso, moedas, itens, personagens, idempotência e auditoria.
-- Requer PostgreSQL 18 (usa gen_random_uuid()). gen_random_uuid()

-- Impede alterar ou apagar linhas de tabelas "somente inserção" (livro-razão e auditoria).
CREATE FUNCTION forbid_modification() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A tabela % é somente de inserção.', TG_TABLE_NAME;
END;
$$;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL CHECK (char_length(username) BETWEEN 3 AND 20),
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  banned        boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);
-- Nome único sem diferenciar maiúsculas de minúsculas.
CREATE UNIQUE INDEX uq_users_username_lower ON users (lower(username));

-- Progresso da conta: Rank de Aventura, Nível do Mundo e stamina.
-- A stamina regenera com o tempo: guardamos o valor e o momento da última atualização,
-- e o servidor calcula a regeneração na hora de ler. Os valores iniciais vêm de rules/game.json.
CREATE TABLE player_progress (
  user_id            uuid PRIMARY KEY REFERENCES users(id),
  adventure_rank     int    NOT NULL DEFAULT 1 CHECK (adventure_rank >= 1),
  adventure_xp       bigint NOT NULL DEFAULT 0 CHECK (adventure_xp >= 0),
  world_level        int    NOT NULL DEFAULT 0 CHECK (world_level >= 0),
  stamina_current    int    NOT NULL DEFAULT 100 CHECK (stamina_current >= 0),
  stamina_max        int    NOT NULL DEFAULT 100 CHECK (stamina_max >= 1),
  stamina_updated_at timestamptz NOT NULL DEFAULT now()
);

-- Tipos de moeda (vêm de rules/currencies.json pelo seed). Só estas moedas podem existir.
CREATE TABLE currency_types (
  id   text PRIMARY KEY,
  name text NOT NULL
);

-- Saldo atual de cada moeda. Inteiro (bigint), nunca negativo (garantido pelo banco).
-- Moedas não têm limite de quantidade e não contam na capacidade do inventário.
CREATE TABLE currencies (
  user_id  uuid   NOT NULL REFERENCES users(id),
  currency text   NOT NULL REFERENCES currency_types(id),
  amount   bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  PRIMARY KEY (user_id, currency)
);

-- Livro-razão: cada ganho ou gasto vira uma linha. Somente inserção.
CREATE TABLE currency_ledger (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       uuid   NOT NULL REFERENCES users(id),
  currency      text   NOT NULL REFERENCES currency_types(id),
  delta         bigint NOT NULL CHECK (delta <> 0),
  balance_after bigint NOT NULL CHECK (balance_after >= 0),
  reason        text   NOT NULL,
  ref           text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ledger_user ON currency_ledger (user_id, id DESC);
CREATE TRIGGER trg_ledger_imutavel
  BEFORE UPDATE OR DELETE ON currency_ledger
  FOR EACH ROW EXECUTE FUNCTION forbid_modification();

-- Catálogo: definição dos itens (vem de rules/catalog.json pelo seed).
-- Personagens, armas e relíquias são únicos (têm nível próprio); o resto empilha.
-- event_ends_at: itens de evento expiram nessa data.
CREATE TABLE items_catalog (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  type          text NOT NULL CHECK (type IN (
                  'CHARACTER', 'WEAPON', 'RELIC', 'ENHANCEMENT',
                  'FOOD', 'NATURE', 'MATERIAL', 'QUEST')),
  rarity        int  NOT NULL CHECK (rarity BETWEEN 1 AND 5),
  tradable      boolean NOT NULL DEFAULT false,
  stackable     boolean NOT NULL DEFAULT false,
  event_ends_at timestamptz,
  CHECK ((type NOT IN ('CHARACTER', 'WEAPON', 'RELIC')) = stackable)
);

-- Personagens do jogador: um registro por jogador e personagem.
-- Duplicatas viram "cópias pendentes"; o jogador ativa uma para subir a constelação (sem volta).
-- Constelação + cópias pendentes nunca passam de 6; acima disso a duplicata vira moeda.
CREATE TABLE characters_owned (
  user_id        uuid NOT NULL REFERENCES users(id),
  character_id   text NOT NULL REFERENCES items_catalog(id),
  level          int  NOT NULL DEFAULT 1 CHECK (level >= 1),
  ascension      int  NOT NULL DEFAULT 0 CHECK (ascension >= 0),
  constellation  int  NOT NULL DEFAULT 0 CHECK (constellation BETWEEN 0 AND 6),
  pending_copies int  NOT NULL DEFAULT 0 CHECK (pending_copies >= 0),
  talent_attack  int  NOT NULL DEFAULT 1 CHECK (talent_attack BETWEEN 1 AND 15),
  talent_skill1  int  NOT NULL DEFAULT 1 CHECK (talent_skill1 BETWEEN 1 AND 15),
  talent_skill2  int  NOT NULL DEFAULT 1 CHECK (talent_skill2 BETWEEN 1 AND 15),
  talent_burst   int  NOT NULL DEFAULT 1 CHECK (talent_burst BETWEEN 1 AND 15),
  obtained_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, character_id),
  CHECK (constellation + pending_copies <= 6)
);

-- Itens únicos (armas e relíquias): cada um é uma linha com um único dono.
-- attributes guarda atributos sorteados (relíquias). Consumir um item (para melhorar outro)
-- não apaga a linha: marca consumed_at, para termos o histórico.
CREATE TABLE item_instances (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_id         text NOT NULL REFERENCES items_catalog(id),
  owner_id           uuid NOT NULL REFERENCES users(id),
  level              int  NOT NULL DEFAULT 1 CHECK (level >= 1),
  ascension          int  NOT NULL DEFAULT 0 CHECK (ascension >= 0),
  refinement         int  NOT NULL DEFAULT 1 CHECK (refinement BETWEEN 1 AND 5),
  locked             boolean NOT NULL DEFAULT false,
  attributes         jsonb NOT NULL DEFAULT '{}'::jsonb,
  trade_locked_until timestamptz,
  source             text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  consumed_at        timestamptz,
  UNIQUE (id, owner_id)
);
CREATE INDEX ix_instances_owner ON item_instances (owner_id) WHERE consumed_at IS NULL;

-- O que cada personagem está usando (arma e relíquias). Um item só pode estar em um lugar.
-- Como a chave aponta para (item, dono), um item equipado NÃO pode mudar de dono:
-- é preciso desequipar antes de trocar.
CREATE TABLE character_equipment (
  user_id          uuid NOT NULL,
  character_id     text NOT NULL,
  slot             text NOT NULL,
  item_instance_id uuid NOT NULL UNIQUE,
  PRIMARY KEY (user_id, character_id, slot),
  FOREIGN KEY (user_id, character_id) REFERENCES characters_owned (user_id, character_id),
  FOREIGN KEY (item_instance_id, user_id) REFERENCES item_instances (id, owner_id)
);

-- Itens empilháveis: uma linha por jogador e item.
CREATE TABLE inventory_stacks (
  user_id    uuid   NOT NULL REFERENCES users(id),
  catalog_id text   NOT NULL REFERENCES items_catalog(id),
  quantity   bigint NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY (user_id, catalog_id)
);

-- Idempotência: repetir a mesma requisição devolve a mesma resposta, sem refazer a ação.
CREATE TABLE idempotency_keys (
  user_id    uuid NOT NULL REFERENCES users(id),
  key        text NOT NULL,
  response   jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
CREATE INDEX ix_idempotency_created ON idempotency_keys (created_at);

-- Auditoria: registro de toda ação que mexe em economia ou conta. Somente inserção.
CREATE TABLE audit_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    uuid REFERENCES users(id),
  action     text NOT NULL,
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_user ON audit_log (user_id, id DESC);
CREATE INDEX ix_audit_action ON audit_log (action, id DESC);
CREATE TRIGGER trg_audit_imutavel
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_modification();
