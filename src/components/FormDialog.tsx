import { Button, Modal, Spinner } from '@heroui/react';
import type { FormEvent, ReactNode } from 'react';

interface FormDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** O ícone de alerta e o papel `alertdialog`, para as ações que pedem confirmação (suspender). */
  danger?: boolean;
  submitLabel: string;
  pendingLabel: string;
  sending: boolean;
  canSubmit?: boolean;
  onSubmit: () => void;
  children: ReactNode;
}

/**
 * O modal de formulário dos designs: abre por cima da tela, que continua atrás (o fundo escurece), com
 * Cancelar e a ação. O `<form>` envolve o corpo e o rodapé, então o Enter envia. Enquanto a chamada anda,
 * nada fecha o modal (RN-08).
 */
export function FormDialog({
  open,
  onClose,
  title,
  subtitle,
  danger = false,
  submitLabel,
  pendingLabel,
  sending,
  canSubmit = true,
  onSubmit,
  children,
}: FormDialogProps) {
  function submit(event: FormEvent) {
    event.preventDefault();
    if (canSubmit && !sending) {
      onSubmit();
    }
  }

  return (
    <Modal.Backdrop isOpen={open} onOpenChange={(isOpen) => !isOpen && !sending && onClose()} isDismissable={!sending}>
      <Modal.Container size="md">
        <Modal.Dialog role={danger ? 'alertdialog' : 'dialog'}>
          {!danger && <Modal.CloseTrigger aria-label="Fechar" />}
          <Modal.Header>
            {danger && (
              <Modal.Icon className="bg-[color-mix(in_oklab,var(--danger)_15%,transparent)] text-(--danger)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3 2 21h20L12 3z" />
                  <path d="M12 10v4M12 18h.01" />
                </svg>
              </Modal.Icon>
            )}
            <Modal.Heading>{title}</Modal.Heading>
            {subtitle && <p className="m-0 text-sm text-(--muted)">{subtitle}</p>}
          </Modal.Header>
          <form onSubmit={submit} noValidate className="contents">
            <Modal.Body className="flex flex-col gap-4">{children}</Modal.Body>
            <Modal.Footer>
              <Button variant="tertiary" onPress={onClose} isDisabled={sending}>
                Cancelar
              </Button>
              <Button type="submit" variant={danger ? 'danger' : 'primary'} isDisabled={!canSubmit} isPending={sending}>
                {sending ? (
                  <>
                    <Spinner size="sm" color="current" />
                    {pendingLabel}
                  </>
                ) : (
                  submitLabel
                )}
              </Button>
            </Modal.Footer>
          </form>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
