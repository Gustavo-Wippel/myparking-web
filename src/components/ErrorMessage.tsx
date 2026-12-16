import { Alert } from '@heroui/react';
import type { ApiError } from '../api/api';

/**
 * Um erro da API na tela: a mensagem e o código da requisição (o `requestId`). Com o código, quem
 * apresenta acha a mesma requisição no log da API, com a Empresa e o Usuário.
 */
export function ErrorMessage({ error }: { error: Pick<ApiError, 'message' | 'requestId'> | null }) {
  if (!error) {
    return null;
  }
  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{error.message}</Alert.Title>
        {error.requestId && (
          <Alert.Description className="font-mono text-xs">Código: {error.requestId}</Alert.Description>
        )}
      </Alert.Content>
    </Alert>
  );
}
