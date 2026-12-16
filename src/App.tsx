import { Spinner } from '@heroui/react';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { useSession } from './auth/session';
import { TopBar } from './components/TopBar';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/home/HomePage';
import { LoginPage } from './pages/LoginPage';
import { TenantsPage } from './pages/platform/TenantsPage';
import { SetPasswordPage } from './pages/SetPasswordPage';
import { StaysPage } from './pages/stays/StaysPage';
import { TeamPage } from './pages/team/TeamPage';
import { PriceTablePage } from './pages/units/PriceTablePage';
import { UnitsPage } from './pages/units/UnitsPage';
import { ROUTES } from './routes';

/**
 * As rotas do front. Os nomes são em português para nunca colidir com um caminho da API,
 * que o proxy do Vite repassa (P1 do plano 004).
 */
export function App() {
  return (
    <Routes>
      <Route element={<Page />}>
        {/* Entrar no sistema */}
        <Route path={ROUTES.login} element={<LoginPage />} />
        <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
        {/* Os links dos e-mails da API: o Convite e a redefinição (front-url + caminho + #token=) */}
        <Route path={ROUTES.setPassword} element={<SetPasswordPage mode="invite" />} />
        <Route path={ROUTES.resetPassword} element={<SetPasswordPage mode="reset" />} />

        {/* Logado: a barra de cima e o conteúdo */}
        <Route element={<LoggedIn />}>
          <Route path={ROUTES.tenants} element={<TenantsPage />} />
          <Route path={ROUTES.home} element={<HomePage />} />
          <Route path={ROUTES.units} element={<UnitsPage />} />
          <Route path={`${ROUTES.units}/:unitId/tabela-de-precos`} element={<PriceTablePage />} />
          <Route path={ROUTES.team} element={<TeamPage />} />
          <Route path={ROUTES.stays} element={<StaysPage />} />
        </Route>

        {/* A raiz e qualquer caminho desconhecido: o login decide, pela Sessão, para onde ir. */}
        <Route path="*" element={<Navigate to={ROUTES.login} replace />} />
      </Route>
    </Routes>
  );
}

/** O fundo ocupa a tela toda, como no design. */
function Page() {
  return (
    <div className="min-h-dvh bg-(--background) font-sans text-(--foreground)">
      <Outlet />
    </div>
  );
}

/**
 * As telas logadas. Enquanto o /auth/me não responde, um indicador; sem Sessão, o login. A tela de cada
 * rota não confere o Perfil: quem decide é a API (RN-01).
 */
function LoggedIn() {
  const { session } = useSession();
  if (session === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner aria-label="Carregando" />
      </div>
    );
  }
  if (session === null) {
    return <Navigate to={ROUTES.login} replace />;
  }
  return (
    <>
      <TopBar session={session} />
      {/* O conteúdo, centralizado em 1120 px, como no design. */}
      <main className="mx-auto flex max-w-[1120px] flex-col gap-6 px-6 py-8">
        <Outlet />
      </main>
    </>
  );
}
