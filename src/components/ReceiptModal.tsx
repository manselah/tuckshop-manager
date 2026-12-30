import { useEffect } from 'react';
import { Copy, MessageCircle, Printer, RotateCcw, X } from 'lucide-react';
import type { Sale, ShopSettings } from '../types';
import { formatDateTime, formatUsd, formatZig } from '../utils/currency';
import { buildReceiptText, buildWhatsAppUrl } from '../utils/messages';

interface ReceiptModalProps {
  sale: Sale;
  settings: ShopSettings;
  customerPhone?: string;
  onClose: () => void;
  onVoid?: (sale: Sale) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function ReceiptModal({
  sale,
  settings,
  customerPhone = '',
  onClose,
  onVoid,
  onNotify,
}: ReceiptModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const receiptText = buildReceiptText(sale, settings);
  const waUrl = buildWhatsAppUrl(customerPhone, receiptText);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      onNotify('Receipt copied to clipboard');
    } catch {
      onNotify('Could not copy automatically — select text manually', true);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="receipt-modal-title">
        <div className="modal-header no-print">
          <div>
            <h2 id="receipt-modal-title">Receipt {sale.receiptNo}</h2>
            <p className="card-subtitle">{formatDateTime(sale.createdAt)}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close receipt">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="receipt-paper" id="printable-receipt">
            <div className="receipt-center">
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {settings.shopName.toUpperCase()}
              </div>
              {settings.tagline && <div style={{ fontSize: 11.5 }}>{settings.tagline}</div>}
              {settings.address && <div style={{ fontSize: 11.5 }}>{settings.address}</div>}
              {settings.phone && <div style={{ fontSize: 11.5 }}>Tel: {settings.phone}</div>}
            </div>

            <hr />

            <div className="receipt-row">
              <span>Receipt</span>
              <span>{sale.receiptNo}</span>
            </div>
            <div className="receipt-row">
              <span>Date</span>
              <span>{formatDateTime(sale.createdAt)}</span>
            </div>
            {sale.customerName && (
              <div className="receipt-row">
                <span>Customer</span>
                <span>{sale.customerName}</span>
              </div>
            )}
            {sale.status === 'voided' && (
              <div
                className="receipt-center"
                style={{
                  marginTop: 8,
                  padding: '4px 8px',
                  border: '1px solid #b42318',
                  color: '#b42318',
                  fontWeight: 700,
                }}
              >
                VOIDED / REFUNDED
              </div>
            )}

            <hr />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {sale.items.map((item, idx) => (
                <div key={`${item.productId ?? 'custom'}_${idx}`}>
                  <div style={{ fontWeight: 600 }}>{item.name}</div>
                  <div className="receipt-row" style={{ fontSize: 12 }}>
                    <span>
                      {item.qty} {item.unit} × {formatUsd(item.unitPriceUsd)}
                    </span>
                    <span>{formatUsd(item.totalUsd)}</span>
                  </div>
                </div>
              ))}
            </div>

            <hr />

            {sale.discountUsd > 0 && (
              <>
                <div className="receipt-row">
                  <span>Subtotal</span>
                  <span>{formatUsd(sale.subtotalUsd)}</span>
                </div>
                <div className="receipt-row">
                  <span>Discount</span>
                  <span>-{formatUsd(sale.discountUsd)}</span>
                </div>
              </>
            )}

            <div className="receipt-row bold">
              <span>TOTAL</span>
              <span>{formatUsd(sale.totalUsd)}</span>
            </div>
            <div className="receipt-row" style={{ fontSize: 11.5, color: '#4a4f46' }}>
              <span>ZiG equiv (@ {sale.exchangeRate.toFixed(2)})</span>
              <span>{formatZig(sale.totalUsd, sale.exchangeRate)}</span>
            </div>

            <div className="receipt-row" style={{ marginTop: 6 }}>
              <span>Method</span>
              <span>
                {sale.paymentMethod.toUpperCase()} ({sale.currencyPaid})
              </span>
            </div>
            {sale.amountPaidNowUsd > 0 && (
              <div className="receipt-row">
                <span>Paid Now</span>
                <span>{formatUsd(sale.amountPaidNowUsd)}</span>
              </div>
            )}
            {sale.creditAddedUsd > 0 && (
              <div className="receipt-row" style={{ fontWeight: 600 }}>
                <span>Added to Credit Tab</span>
                <span>{formatUsd(sale.creditAddedUsd)}</span>
              </div>
            )}
            {sale.changeUsd > 0 && (
              <div className="receipt-row">
                <span>Change Given</span>
                <span>{formatUsd(sale.changeUsd)}</span>
              </div>
            )}
            {sale.note && (
              <div style={{ marginTop: 6, fontSize: 11.5 }}>Note: {sale.note}</div>
            )}

            <hr />
            <div className="receipt-center" style={{ fontSize: 11.5 }}>
              {settings.ecocashCode && <div>EcoCash: {settings.ecocashCode}</div>}
              {settings.receiptFooter && (
                <div style={{ marginTop: 4 }}>{settings.receiptFooter}</div>
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer no-print" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {onVoid && sale.status === 'completed' && (
              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={() => onVoid(sale)}
              >
                <RotateCcw size={14} /> Void Sale
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
              <Copy size={14} /> Copy
            </button>
            <a
              className="btn btn-whatsapp btn-sm"
              href={waUrl}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={14} /> WhatsApp
            </a>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
