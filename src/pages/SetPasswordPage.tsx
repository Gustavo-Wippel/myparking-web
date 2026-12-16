import { Button, Card, FieldError, Input, Label, Spinner, TextField } from '@heroui/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, toApiError, type ApiError } from '../api/api';
import { forgetLinkToken, linkToken } from '../auth/linkToken';
import { checkPassword } from '../auth/passwordRules';
import { ErrorMessage } from '../components/ErrorMessage';
import { LOGIN_NOTICE, ROUTES } from '../routes';
import { EntryLayout } from './LoginPage';

/** O código da API para o link usado, vencido ou inexistente (InvalidPasswordTokenException). */
const INVALID_LINK = 'INVALID_PASSWORD_LINK';

const COPY = {
  invite: {
    title: 'Defina a sua senha',
    lead: 'Você recebeu um Convite para o MyParking. Depois de definir a senha, é só entrar.',
  },
  reset: {
    title: 'Crie uma senha nova',
    lead: 'O link vale por 30 minutos e só pode ser usado uma vez. As suas Sessões abertas serão encerradas.',
  },
} as const;

/**
 * Definir a senha pelo link do e-mail (RF-02): o Convite (`/definir-senha`) e a redefinição
 * (`/redefinir-senha`) usam a mesma chamada, `POST /auth/password-reset/confirm`, e mudam só o texto.
 * O token já saiu da barra no `main.tsx` (RN-05); aqui ele vem da memória.
 */
export function SetPasswordPage({ mode }: { mode: keyof typeof COPY }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const token = linkToken();

  // As regras conferidas ao digitar (RN-09). A das senhas comuns e do e-mail fica na API.
  const rules = checkPassword(password);
  const same = repeat.length > 0 && password === repeat;
  const ready = rules.every((result) => result.ok) && same;
  // As mensagens da API para o campo, como a da senha comum (WeakPasswordException: VALIDATION_ERROR).
  const passwordProblems = error?.fieldErrors.filter((violation) => violation.field === 'password') ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || !token) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      await api.post('/auth/password-reset/confirm', { token, password });
      forgetLinkToken();
      navigate(`${ROUTES.login}?aviso=${LOGIN_NOTICE.passwordSet}`, { replace: true });
    } catch (failure) {
      // Tela de entrada: o erro fica aqui (RN-07). Uma senha fraca não gasta o link: dá para tentar de novo.
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  const copy = COPY[mode];
  const linkUnusable = !token || error?.code === INVALID_LINK;
  return (
    <EntryLayout>
      <Card className="w-full max-w-[440px]">
        <Card.Header>
          <h1 className="text-xl font-semibold">{copy.title}</h1>
          <Card.Description>{copy.lead}</Card.Description>
        </Card.Header>
        <Card.Content>
          {linkUnusable ? (
            <div className="flex flex-col gap-4">
              {token ? (
                <ErrorMessage error={error} />
              ) : (
                <ErrorMessage
                  // Sem token na memória: um F5 depois de ele sair da barra, ou um link cortado no e-mail.
                  error={{
                    message: 'Abra de novo o link do e-mail. Por segurança, ele sai da barra de endereço assim que a página abre.',
                    requestId: null,
                  }}
                />
              )}
              <Link className="button button--secondary button--full-width" to={ROUTES.forgotPassword}>
                Pedir um novo link
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              {passwordProblems.length === 0 && <ErrorMessage error={error} />}
              <TextField
                fullWidth
                isRequired
                type="password"
                name="password"
                autoComplete="new-password"
                value={password}
                onChange={(value) => {
                  setPassword(value);
                  setError(null);
                }}
                isInvalid={passwordProblems.length > 0}
                aria-describedby="password-rules"
              >
                <Label>Nova senha</Label>
                <Input />
                <FieldError>{passwordProblems.map((violation) => violation.message).join(' ')}</FieldError>
              </TextField>
              <TextField
                fullWidth
                isRequired
                type="password"
                name="repeat"
                autoComplete="new-password"
                value={repeat}
                onChange={setRepeat}
                aria-describedby="password-rules"
              >
                <Label>Repita a senha</Label>
                <Input />
              </TextField>
              <ul
                id="password-rules"
                aria-label="Regras da senha"
                aria-live="polite"
                className="m-0 flex list-none flex-col gap-1.5 rounded-xl bg-(--surface-secondary) px-4 py-3 text-[13px]"
              >
                {rules.map(({ rule, ok }) => (
                  <Rule key={rule.id} state={ok ? 'ok' : 'missing'} text={rule.text} />
                ))}
                <Rule state={same ? 'ok' : 'missing'} text="As duas senhas são iguais" />
                <Rule state="server" text="Fora da lista de senhas comuns e sem o seu e-mail (conferida ao enviar)" />
              </ul>
              {/* Só habilita quando as regras do front passam (RN-09); desabilitado enquanto a chamada anda (RN-08). */}
              <Button type="submit" variant="primary" fullWidth isDisabled={!ready} isPending={sending}>
                {sending ? (
                  <>
                    <Spinner size="sm" color="current" />
                    Definindo…
                  </>
                ) : (
                  'Definir senha'
                )}
              </Button>
            </form>
          )}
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

const RULE_STATE = {
  ok: { label: 'Cumprida', path: <path d="M20 6 9 17l-5-5" />, color: 'text-(--foreground)' },
  missing: { label: 'Falta', path: <circle cx="12" cy="12" r="9" />, color: 'text-(--muted)' },
  server: {
    label: 'Conferida ao enviar',
    path: <path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z" />,
    color: 'text-(--muted)',
  },
} as const;

/** Uma linha das regras: o ícone diz o estado, também para o leitor de tela (o aria-label). */
function Rule({ state, text }: { state: keyof typeof RULE_STATE; text: string }) {
  const look = RULE_STATE[state];
  return (
    <li className={`flex items-center gap-2 ${look.color}`} data-state={state}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" role="img" aria-label={look.label}>
        {look.path}
      </svg>
      {text}
    </li>
  );
}
