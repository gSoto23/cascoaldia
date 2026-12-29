interface ConfirmProps {
  question: string;
  action: string;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

export function Confirm({ question, action, onConfirm, onCancel }: ConfirmProps) {
  return (
    <div className="card stack" role="alertdialog" aria-label={action}>
      <p>{question}</p>
      <button className="pill" autoFocus onClick={() => void onConfirm()}>
        {action}
      </button>
      <button className="pill gray" onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}
