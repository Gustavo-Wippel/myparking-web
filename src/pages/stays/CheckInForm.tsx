import { Description, FieldError, Input, Label, ListBox, Select, TextField } from '@heroui/react';
import { useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { Brand, StayResponse, UnitResponse } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { FormDialog } from '../../components/FormDialog';

/** O mesmo formato da API (LicensePlate.INPUT_REGEX): antigo (ABC1234) ou Mercosul (ABC1D23), com ou sem hífen. */
const PLATE = /^\s*[A-Za-z]{3}-?[0-9][A-Za-z0-9][0-9]{2}\s*$/;
const TYPE_LABEL = { CAR: 'Carro', MOTORCYCLE: 'Moto' } as const;

interface CheckInFormProps {
  /** A Unidade do Check-in; `null` com o modal fechado. */
  unit: UnitResponse | null;
  brands: Brand[];
  onClose: () => void;
  onCheckedIn: (stay: StayResponse) => void;
}

/**
 * O Check-in (RF-06): a placa, e a marca e o modelo em listas do Catálogo de veículos. O tipo (carro ou moto)
 * não é pedido: vem do modelo (RN-05). O horário também não: é o do servidor (RN-08). Enquanto a chamada anda,
 * o botão fica desabilitado; isso evita o duplo clique, mas quem garante que a placa não entra duas vezes é a
 * API, com o índice único das Estadias em aberto.
 */
export function CheckInForm({ unit, brands, onClose, onCheckedIn }: CheckInFormProps) {
  const [plate, setPlate] = useState('');
  const [brand, setBrand] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const brandObj = brands.find((b) => b.name === brand);
  const modelObj = brandObj?.models.find((m) => m.name === model);
  const plateProblem = !submitted ? undefined : !plate.trim() ? 'Placa é obrigatória' : !PLATE.test(plate) ? 'Placa deve estar no formato antigo (ABC1234) ou Mercosul (ABC1D23)' : undefined;
  // A placa já em aberto (409 STAY_ALREADY_OPEN) é um problema da placa: aparece no campo, com o código.
  const duplicate = error?.code === 'STAY_ALREADY_OPEN' ? error : null;
  const plateMessage = plateProblem ?? error?.fieldError('licensePlate') ?? (duplicate ? `${duplicate.message} (código: ${duplicate.requestId})` : undefined);

  function close() {
    setPlate('');
    setBrand(null);
    setModel(null);
    setSubmitted(false);
    setError(null);
    onClose();
  }

  async function submit() {
    setSubmitted(true);
    if (!unit || !PLATE.test(plate) || !brandObj || !modelObj) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      // A placa vai como foi digitada: a API tira o hífen e os espaços e põe em maiúsculas.
      const stay = (await api.post<StayResponse>(`/units/${unit.id}/stays`, { licensePlate: plate, brand, model })).data;
      onCheckedIn(stay);
      close();
    } catch (failure) {
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  const otherError = error && !duplicate && error.fieldErrors.length === 0 ? error : null;
  return (
    <FormDialog
      open={unit !== null}
      onClose={close}
      title="Check-in"
      subtitle={unit?.name}
      submitLabel="Registrar entrada"
      pendingLabel="Registrando…"
      sending={sending}
      onSubmit={submit}
    >
      <ErrorMessage error={otherError} />
      <TextField
        fullWidth
        isRequired
        name="licensePlate"
        value={plate}
        onChange={(value) => {
          setPlate(value.toUpperCase());
          if (duplicate) setError(null);
        }}
        isInvalid={Boolean(plateMessage)}
        maxLength={8}
        autoComplete="off"
      >
        <Label>Placa</Label>
        <Input className="font-mono tracking-wider uppercase" />
        {plateMessage ? <FieldError>{plateMessage}</FieldError> : <Description>Formato antigo (ABC1234) ou Mercosul (ABC1D23).</Description>}
      </TextField>
      <div className="grid grid-cols-2 gap-3">
        <Select
          fullWidth
          isRequired
          placeholder="Escolha a marca"
          value={brand}
          onChange={(value) => {
            setBrand(value ? String(value) : null);
            setModel(null);
          }}
          isInvalid={submitted && !brandObj}
        >
          <Label>Marca</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <FieldError>Marca é obrigatória</FieldError>
          <Select.Popover>
            <ListBox>
              {brands.map((b) => (
                <ListBox.Item key={b.name} id={b.name} textValue={b.name}>
                  {b.name}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
        <Select
          fullWidth
          isRequired
          placeholder={brandObj ? 'Escolha o modelo' : 'Escolha a marca antes'}
          isDisabled={!brandObj}
          value={model}
          onChange={(value) => setModel(value ? String(value) : null)}
          isInvalid={submitted && Boolean(brandObj) && !modelObj}
        >
          <Label>Modelo</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <FieldError>Modelo é obrigatório</FieldError>
          <Select.Popover>
            <ListBox>
              {(brandObj?.models ?? []).map((m) => (
                <ListBox.Item key={m.name} id={m.name} textValue={m.name}>
                  <span className="flex w-full justify-between gap-2">
                    {m.name}
                    <span className="text-xs text-(--muted)">{TYPE_LABEL[m.type]}</span>
                  </span>
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
      </div>
      <p className="m-0 text-[13px]">
        {modelObj
          ? `Tipo: ${TYPE_LABEL[modelObj.type]}, pelo Catálogo de veículos. A Estadia usa a Tabela de preços vigente agora.`
          : 'O tipo (carro ou moto) vem do modelo escolhido.'}
      </p>
    </FormDialog>
  );
}
