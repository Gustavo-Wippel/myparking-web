import { useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { TenantResponse } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Field } from '../../components/Field';
import { FormDialog } from '../../components/FormDialog';

export type StatusAction = 'suspend' | 'reactivate';

interface TenantStatusDialogProps {
  /** A Empresa e a ação; `null` com o diálogo fechado. */
  target: { tenant: TenantResponse; action: StatusAction } | null;
  onClose: () => void;
  onChanged: (tenant: TenantResponse) => void;
}

/**
 * Suspender e reativar (RF-03, RN-04). Suspender pede o motivo, que fica no histórico de status, e a
 * confirmação; reativar pede só a confirmação. A Empresa suspensa é recusada na próxima requisição
 * (403 TENANT_SUSPENDED), e o front de quem estiver logado nela vai para o login (RN-07).
 */
export function TenantStatusDialog({ target, onClose, onChanged }: TenantStatusDialogProps) {
  const [reason, setReason] = useState('');
  const [missingReason, setMissingReason] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  function close() {
    setReason('');
    setMissingReason(false);
    setError(null);
    onClose();
  }

  async function submit() {
    if (!target) {
      return;
    }
    const suspending = target.action === 'suspend';
    // A tela ajuda: sem motivo, nem chama a API (que também recusaria, com 400 "Motivo é obrigatório").
    if (suspending && reason.trim().length === 0) {
      setMissingReason(true);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const path = `/platform/tenants/${target.tenant.id}/${target.action}`;
      const changed = (await api.post<TenantResponse>(path, suspending ? { reason: reason.trim() } : undefined)).data;
      onChanged(changed);
      close();
    } catch (failure) {
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  const suspending = target?.action === 'suspend';
  const name = target?.tenant.name ?? '';
  return (
    <FormDialog
      open={target !== null}
      onClose={close}
      danger={suspending}
      title={suspending ? `Suspender ${name}?` : `Reativar ${name}?`}
      submitLabel={suspending ? 'Suspender' : 'Reativar'}
      pendingLabel={suspending ? 'Suspendendo…' : 'Reativando…'}
      sending={sending}
      onSubmit={submit}
    >
      {suspending ? (
        <>
          <p className="m-0">
            A partir da próxima requisição, todos os Usuários desta Empresa recebem "Esta Empresa está suspensa." e voltam para
            o login. Os dados ficam guardados até a reativação.
          </p>
          {(error?.fieldErrors.length ?? 0) === 0 && <ErrorMessage error={error} />}
          <Field
            label="Motivo"
            name="reason"
            value={reason}
            onChange={(value) => {
              setReason(value);
              setMissingReason(false);
            }}
            multiline
            error={error}
            localError={missingReason ? 'Motivo é obrigatório' : undefined}
            description="Fica no histórico de status da Empresa."
          />
        </>
      ) : (
        <>
          <p className="m-0">A Empresa volta a ser atendida na próxima requisição, com os mesmos dados.</p>
          <ErrorMessage error={error} />
        </>
      )}
    </FormDialog>
  );
}
