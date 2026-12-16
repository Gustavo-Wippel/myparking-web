import { useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { TenantResponse } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Field } from '../../components/Field';
import { FormDialog } from '../../components/FormDialog';
import { canonicalCnpj } from '../../utils/format';

/** A mesma regra do slug na API (TenantDatabaseNames.SLUG_REGEX e MAX_SLUG_LENGTH). */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SLUG_MAX = 45;

interface TenantFormProps {
  open: boolean;
  onClose: () => void;
  /** O cadastro terminou: a API respondeu 201, com a Empresa ACTIVE ou FAILED. */
  onCreated: (tenant: TenantResponse) => void;
}

/**
 * Cadastrar Empresa (RF-03). O `POST /platform/tenants` cria o banco dela na hora e responde `201` nos
 * dois desfechos: o cadastro existe, e o corpo diz se o banco ficou pronto (ACTIVE) ou não (FAILED).
 * Por isso a tela olha o `status` da resposta, e não só o código HTTP.
 */
export function TenantForm({ open, onClose, onCreated }: TenantFormProps) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [failed, setFailed] = useState(false);

  const slugProblem =
    slug.length > 0 && (!SLUG.test(slug) || slug.length > SLUG_MAX)
      ? `Só letras minúsculas sem acento e números, com hífens apenas entre eles, até ${SLUG_MAX} caracteres (ex.: centro-sul).`
      : undefined;
  const canSubmit = name.trim().length > 0 && slug.length > 0 && !slugProblem && canonicalCnpj(cnpj).length > 0;

  function close() {
    setName('');
    setSlug('');
    setCnpj('');
    setError(null);
    setFailed(false);
    onClose();
  }

  async function submit() {
    setSending(true);
    setError(null);
    setFailed(false);
    try {
      const tenant = (
        await api.post<TenantResponse>('/platform/tenants', { name: name.trim(), slug, cnpj: canonicalCnpj(cnpj) })
      ).data;
      onCreated(tenant);
      if (tenant.status === 'FAILED') {
        // O cadastro existe, mas o banco não: o modal avisa, e a lista já mostra a Empresa como "Falhou".
        setFailed(true);
      } else {
        close();
      }
    } catch (failure) {
      // 400: os erros por campo (o CNPJ inválido); 409 TENANT_ALREADY_EXISTS: slug ou CNPJ repetido, também no campo.
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  const fieldErrors = error?.fieldErrors.length ?? 0;
  // O 409 aponta o campo que bateu (slug ou CNPJ). Diferente de um 400 de formato, é um conflito com outra Empresa:
  // a mensagem vai no campo com o código, para quem for investigar no log, como no design.
  const duplicate = error?.code === 'TENANT_ALREADY_EXISTS' ? error.fieldErrors[0] : undefined;
  const duplicateMessage = duplicate && `${duplicate.message} (código: ${error!.requestId})`;
  return (
    <FormDialog
      open={open}
      onClose={close}
      title="Cadastrar Empresa"
      submitLabel="Cadastrar"
      pendingLabel="Criando o banco…"
      sending={sending}
      canSubmit={canSubmit && !failed}
      onSubmit={submit}
    >
      <p className="m-0">O cadastro cria o banco da Empresa na hora. O Gestor vem depois, pelo botão "Cadastrar Gestor".</p>
      {failed && (
        <ErrorMessage
          error={{
            message: 'A Empresa foi cadastrada, mas o banco não foi criado (FAILED). Ela aparece na lista como "Falhou", com o botão "Reprocessar".',
            requestId: null,
          }}
        />
      )}
      {fieldErrors === 0 && <ErrorMessage error={error} />}
      <Field label="Nome" name="name" value={name} onChange={setName} error={error} />
      <Field
        label="Slug"
        name="slug"
        value={slug}
        onChange={(value) => setSlug(value.trim())}
        error={error}
        localError={slugProblem ?? (duplicate?.field === 'slug' ? duplicateMessage : undefined)}
        className="font-mono"
        description={`Minúsculas, números e hífens. Vira o nome do banco: parking_${(slug || 'centro-sul').replaceAll('-', '_')}.`}
      />
      <Field
        label="CNPJ"
        name="cnpj"
        value={cnpj}
        onChange={setCnpj}
        error={error}
        localError={duplicate?.field === 'cnpj' ? duplicateMessage : undefined}
        inputMode="text"
      />
    </FormDialog>
  );
}
