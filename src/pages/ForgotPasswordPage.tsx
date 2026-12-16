import { Alert, Button, Card, FieldError, Input, Label, Spinner, TextField } from '@heroui/react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, toApiError, type ApiError } from '../api/api';
import type { MessageResponse } from '../api/types';
import { ErrorMessage } from '../components/ErrorMessage';
import { ROUTES } from '../routes';
import { EntryLayout } from './LoginPage';

/**
 * Só o formato: algo@algo.algo, sem espaço. Quem decide se o e-mail é válido de verdade é a API (@Email);
 * aqui é só para não mandar o que claramente não é um e-mail.
 */
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "Esqueci minha senha" (RF-02). A resposta é sempre a mesma frase, exista o e-mail ou não (ADR 0015,
 * RN-12 da análise 003): a tela mostra o que a API disse, e a API nunca diz se a conta existe. Assim,
 * ninguém usa esta tela para descobrir quem tem conta no MyParking (a "enumeração de usuários").
 */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const valid = EMAIL_FORMAT.test(email.trim());
  const showFormat = email.length > 0 && !valid;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid) {
      return;
    }
    setSending(true);
    setError(null);
    setAnswer(null);
    try {
      setAnswer((await api.post<MessageResponse>('/auth/password-reset', { email: email.trim() })).data.message);
    } catch (failure) {
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  return (
    <EntryLayout>
      <Card className="w-full max-w-[400px]">
        <Card.Header>
          <h1 className="text-xl font-semibold">Esqueci minha senha</h1>
          <Card.Description>
            Informe o seu e-mail. Se ele estiver cadastrado, enviamos um link para criar uma senha nova.
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <ErrorMessage error={error} />
            {answer && (
              <Alert status="success" role="status">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{answer}</Alert.Title>
                  <Alert.Description>O link vale por 30 minutos e só pode ser usado uma vez.</Alert.Description>
                </Alert.Content>
              </Alert>
            )}
            <TextField
              fullWidth
              isRequired
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(value) => {
                setEmail(value);
                setAnswer(null);
              }}
              isInvalid={showFormat}
            >
              <Label>E-mail</Label>
              <Input />
              <FieldError>Digite um e-mail completo, como nome@empresa.com.br.</FieldError>
            </TextField>
            <Button type="submit" variant="primary" fullWidth isDisabled={!valid} isPending={sending}>
              {sending ? (
                <>
                  <Spinner size="sm" color="current" />
                  Enviando…
                </>
              ) : (
                'Enviar o link'
              )}
            </Button>
          </form>
        </Card.Content>
        <Card.Footer className="justify-center">
          <Link className="link" to={ROUTES.login}>
            Voltar ao login
          </Link>
        </Card.Footer>
      </Card>
    </EntryLayout>
  );
}
