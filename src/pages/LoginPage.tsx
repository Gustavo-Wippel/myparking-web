import { Alert, Button, Card, Input, Label, Spinner, TextField } from '@heroui/react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { api, toApiError, type ApiError } from '../api/api';
import { isTenantChoice, type LoginResponse, type SessionResponse, type TenantChoiceResponse } from '../api/types';
import { homeOf, useSession } from '../auth/session';
import { ErrorMessage } from '../components/ErrorMessage';
import { Logo } from '../components/Logo';
import { LOGIN_NOTICE, ROUTES } from '../routes';
import { ChooseTenant } from './ChooseTenantPage';

/**
 * O login (RF-01). Com uma opção só, a API já abre a Sessão; com várias, devolve um tíquete de 2 minutos
 * e a lista, e a escolha acontece aqui mesmo, sem trocar de URL: o tíquete fica só na memória da tela,
 * nunca na barra de endereço nem no histórico.
 */
export function LoginPage() {
  const { session, signedIn } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [choice, setChoice] = useState<TenantChoiceResponse | null>(null);

  // Já logado (um F5 no /login, ou o botão voltar): vai para a tela inicial.
  if (session) {
    return <Navigate to={homeOf(session)} replace />;
  }

  function opened(opened: SessionResponse) {
    signedIn(opened);
    navigate(homeOf(opened), { replace: true });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const response = (await api.post<LoginResponse>('/auth/login', { email, password })).data;
      if (isTenantChoice(response)) {
        setChoice(response);
      } else {
        opened(response);
      }
    } catch (failure) {
      // Tela de entrada: o erro fica aqui, inclusive a senha errada (RN-07).
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  if (choice) {
    return (
      <EntryLayout>
        <ChooseTenant
          choice={choice}
          onOpened={opened}
          onBack={() => {
            setChoice(null);
            setPassword('');
          }}
        />
      </EntryLayout>
    );
  }

  const suspended = params.get('aviso') === LOGIN_NOTICE.tenantSuspended;
  const passwordSet = params.get('aviso') === LOGIN_NOTICE.passwordSet;
  return (
    <EntryLayout>
      <Card className="w-full max-w-[400px]">
        <Card.Header>
          <h1 className="text-xl font-semibold">Entrar</h1>
          <Card.Description>Use o e-mail e a senha do seu Convite.</Card.Description>
        </Card.Header>
        <Card.Content>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <ErrorMessage error={error} />
          {suspended && !error && (
            <Alert status="warning" role="alert">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Esta Empresa está suspensa.</Alert.Title>
                <Alert.Description>Sua Sessão foi encerrada. Fale com o MyParking para reativar o acesso.</Alert.Description>
              </Alert.Content>
            </Alert>
          )}
          {passwordSet && !error && (
            <Alert status="success" role="status">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Senha definida.</Alert.Title>
                <Alert.Description>Agora é só entrar com o seu e-mail e a senha nova.</Alert.Description>
              </Alert.Content>
            </Alert>
          )}
          <TextField fullWidth isRequired type="email" name="email" autoComplete="username" value={email} onChange={setEmail}>
            <Label>E-mail</Label>
            <Input />
          </TextField>
          <TextField
            fullWidth
            isRequired
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
          >
            <Label>Senha</Label>
            <Input />
          </TextField>
          {/* Desabilitado enquanto a chamada anda (RN-08). */}
          <Button type="submit" variant="primary" fullWidth isPending={sending}>
            {sending ? (
              <>
                <Spinner size="sm" color="current" />
                Entrando…
              </>
            ) : (
              'Entrar'
            )}
          </Button>
        </form>
        </Card.Content>
        <Card.Footer className="justify-center">
          <Link className="link" to={ROUTES.forgotPassword}>
            Esqueci minha senha
          </Link>
        </Card.Footer>
      </Card>
    </EntryLayout>
  );
}

/** O fundo das telas de entrada: a marca e o cartão no centro da tela. */
export function EntryLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-12">
      <Logo />
      {children}
    </div>
  );
}
