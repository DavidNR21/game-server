import type { FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from './app-error.js';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

// Formato ÚNICO de erro de toda a API:
// { "error": { "code": "...", "message": "...", "details": ..., "requestId": "..." } }
function send(
  reply: FastifyReply,
  request: FastifyRequest,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
) {
  return reply.status(statusCode).send({
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
      requestId: request.id,
    },
  });
}

// Erros que o próprio Fastify gera (JSON inválido, corpo grande demais, limite de requisições...).
const HTTP_ERRORS: Record<number, { code: string; message: string }> = {
  400: { code: 'BAD_REQUEST', message: 'Requisição inválida.' },
  401: { code: 'UNAUTHORIZED', message: 'Autenticação necessária.' },
  403: { code: 'FORBIDDEN', message: 'Você não tem permissão para isso.' },
  404: { code: 'NOT_FOUND', message: 'Não encontrado.' },
  413: { code: 'PAYLOAD_TOO_LARGE', message: 'O corpo da requisição é grande demais.' },
  415: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Tipo de conteúdo não suportado.' },
  429: { code: 'RATE_LIMITED', message: 'Muitas requisições. Tente novamente em instantes.' },
};

function statusOf(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const status = (error as { statusCode: unknown }).statusCode;
    return typeof status === 'number' ? status : undefined;
  }
  return undefined;
}

export function errorHandler(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof AppError) {
    return send(reply, request, error.statusCode, error.code, error.message, error.details);
  }

  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return send(reply, request, 400, 'VALIDATION_ERROR', 'Dados inválidos.', details);
  }

    // Erros de validação do "schema" da rota (body, query ou params).
  if (hasZodFastifySchemaValidationErrors(error)) {
    const details = error.validation.map((item) => ({
      field: item.instancePath.replace(/^\//, '').replaceAll('/', '.'),
      message: item.message ?? 'Valor inválido.',
    }));
    return send(reply, request, 400, 'VALIDATION_ERROR', 'Dados inválidos.', details);
  }

  const status = statusOf(error);
  if (status !== undefined && status >= 400 && status < 500) {
    const known = HTTP_ERRORS[status] ?? { code: 'REQUEST_ERROR', message: 'Erro na requisição.' };
    return send(reply, request, status, known.code, known.message);
  }

  // Qualquer outra coisa é um bug nosso: registra o detalhe no log,
  // mas NÃO mostra a causa para o cliente.
  request.log.error({ err: error }, 'Erro não tratado');
  return send(reply, request, 500, 'INTERNAL_ERROR', 'Erro interno do servidor.');
}

export function notFoundHandler(request: FastifyRequest, reply: FastifyReply) {
  return send(reply, request, 404, 'NOT_FOUND', 'Rota não encontrada.');
}
