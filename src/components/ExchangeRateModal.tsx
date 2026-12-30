import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { DisplayCurrencyMode } from '../types';
import { formatDateTime } from '../utils/currency';

interface ExchangeRateModalProps {
  currentRate: number;
  updatedAt: string;
  displayCurrency: DisplayCurrencyMode;
  onSave: (rate: number, displayCurrency: DisplayCurrencyMode) => void;
  onClose: () => void;
}

export function ExchangeRateModal({
  currentRate,
  updatedAt,
  displayCurrency,
  onSave,
  onClose,
}: ExchangeRateModalProps) {
  const [rateInput, setRateInput] = useState(String(currentRate));
  const [mode, setMode] = useState<DisplayCurrencyMode>(displayCurrency);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(rateInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter a valid positive rate (e.g. 28.00).');
      return;
    }
    onSave(Math.round(parsed * 100) / 100, mode);
    onClose();
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <form
        className="modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rate-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="rate-modal-title">USD / ZiG Exchange Rate</h2>
            <p className="card-subtitle">Last updated {formatDateTime(updatedAt)}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label htmlFor="quick-rate-input">ZiG per $1.00 USD</label>
            <input
              id="quick-rate-input"
              type="number"
              step="0.01"
              min="0.01"
              className="input mono"
              value={rateInput}
              onChange={(e) => {
                setRateInput(e.target.value);
                setError('');
              }}
              autoFocus
            />
            {error && <span className="field-hint" style={{ color: 'var(--danger)' }}>{error}</span>}
            <span className="field-hint">
              Prices are stored in USD so stock value stays accurate. ZiG prices update live across the POS, Credit Book, and Receipts.
            </span>
          </div>

          <div className="field">
            <label>Price Display Mode</label>
            <div className="segmented" style={{ width: 'fit-content' }}>
              <button
                type="button"
                className={mode === 'BOTH' ? 'active' : ''}
                onClick={() => setMode('BOTH')}
              >
                USD + ZiG
              </button>
              <button
                type="button"
                className={mode === 'USD' ? 'active' : ''}
                onClick={() => setMode('USD')}
              >
                USD Only
              </button>
              <button
                type="button"
                className={mode === 'ZiG' ? 'active' : ''}
                onClick={() => setMode('ZiG')}
              >
                ZiG Only
              </button>
            </div>
          </div>

          <div className="callout info">
            <div>
              Quick preview: <strong>$1.00</strong> ={' '}
              <strong className="mono">
                ZiG {(Number.isFinite(parseFloat(rateInput)) && parseFloat(rateInput) > 0 ? parseFloat(rateInput) : currentRate).toFixed(2)}
              </strong>{' '}
              · <strong>$5.00</strong> ={' '}
              <strong className="mono">
                ZiG {((Number.isFinite(parseFloat(rateInput)) && parseFloat(rateInput) > 0 ? parseFloat(rateInput) : currentRate) * 5).toFixed(2)}
              </strong>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Update Rate
          </button>
        </div>
      </form>
    </div>
  );
}
