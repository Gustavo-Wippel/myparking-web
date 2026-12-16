import { Button, Modal, Spinner } from '@heroui/react';
import { useEffect, useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { StayResponse, UnitResponse } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { formatDuration, formatMoment, formatMoney } from '../../utils/format';

const TYPE_LABEL = { CAR: 'Carro', MOTORCYCLE: 'Moto' } as const;

interface CheckoutDialogProps {
  /** A Estadia; `null` com o modal fechado. */
  stay: StayResponse | null;
  unit: UnitResponse | null;
  onClose: () => void;
  onCheckedOut: (stay: StayResponse) => void;
}

/**
 * O Checkout (RF-06): confirmar, a chamada e o valor. O valor vem da API, calculado na saída com a Tabela de
 * preços da entrada (RN-06); a tela só formata. Uma segunda tentativa (outra aba, um duplo clique que
 * escapasse) recebe 409 STAY_ALREADY_CLOSED, e o valor nunca é cobrado duas vezes.
 */
export function CheckoutDialog({ stay, unit, onClose, onCheckedOut }: CheckoutDialogProps) {
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<StayResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    setDone(null);
    setError(null);
  }, [stay]);

  async function confirm() {
    if (!stay) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      const closed = (await api.post<StayResponse>(`/stays/${stay.id}/checkout`)).data;
      setDone(closed);
      onCheckedOut(closed);
    } catch (failure) {
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  const shown = done ?? stay;
  return (
    <Modal.Backdrop isOpen={stay !== null} onOpenChange={(open) => !open && !sending && onClose()} isDismissable={!sending}>
      <Modal.Container size="md">
        <Modal.Dialog>
          {!sending && <Modal.CloseTrigger aria-label="Fechar" />}
          <Modal.Header>
            <Modal.Heading>{done ? 'Checkout feito' : `Checkout de ${stay?.licensePlate ?? ''}`}</Modal.Heading>
            <p className="m-0 text-sm text-(--muted)">{unit?.name}</p>
          </Modal.Header>
          <Modal.Body className="flex flex-col gap-5">
            {done && done.amount !== null && (
              <div role="status" className="flex flex-col items-center gap-1 rounded-2xl bg-(--surface-secondary) p-4">
                <span className="text-[13px]">Valor a cobrar</span>
                <span className="text-4xl font-bold tracking-tight">{formatMoney(done.amount)}</span>
                <span className="text-xs text-(--muted)">Calculado pela API com a Tabela de preços da entrada.</span>
              </div>
            )}
            {shown && (
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-(--muted)">Placa</dt>
                <dd className="m-0 font-mono font-semibold tracking-wider">{shown.licensePlate}</dd>
                <dt className="text-(--muted)">Veículo</dt>
                <dd className="m-0">
                  {shown.brand} {shown.model} ({TYPE_LABEL[shown.vehicleType]})
                </dd>
                <dt className="text-(--muted)">Entrada</dt>
                <dd className="m-0">
                  {formatMoment(shown.checkInAt)}
                  {shown.checkInBy && `, por ${shown.checkInBy}`}
                </dd>
                {shown.checkOutAt && (
                  <>
                    <dt className="text-(--muted)">Saída</dt>
                    <dd className="m-0">
                      {formatMoment(shown.checkOutAt)}
                      {shown.checkOutBy && `, por ${shown.checkOutBy}`}
                    </dd>
                  </>
                )}
                <dt className="text-(--muted)">Permanência</dt>
                <dd className="m-0">{formatDuration(shown.checkInAt, shown.checkOutAt ?? new Date())}</dd>
              </dl>
            )}
            {!done && <p className="m-0">O valor é calculado pela API no momento da saída, com a Tabela de preços da entrada.</p>}
            <ErrorMessage error={error} />
          </Modal.Body>
          <Modal.Footer>
            {done ? (
              <Button variant="primary" onPress={onClose}>
                Fechar
              </Button>
            ) : (
              <>
                <Button variant="tertiary" onPress={onClose} isDisabled={sending}>
                  Cancelar
                </Button>
                {/* Desabilitado enquanto a chamada anda (RN-08): o segundo clique não sai. */}
                <Button variant="primary" onPress={confirm} isPending={sending}>
                  {sending ? (
                    <>
                      <Spinner size="sm" color="current" />
                      Calculando…
                    </>
                  ) : (
                    'Confirmar saída'
                  )}
                </Button>
              </>
            )}
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
