import { useState } from "react";
import { Check, Copy, X } from "lucide-react";

interface TransferModalProps {
  isOpen: boolean;
  payload: string;
  importError: string;
  onChangePayload: (value: string) => void;
  onClose: () => void;
  onImport: () => void;
}

export function TransferModal({
  isOpen,
  payload,
  importError,
  onChangePayload,
  onClose,
  onImport,
}: TransferModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 max-w-lg w-full space-y-4 shadow-2xl">
        <div className="flex justify-between items-center pb-2 border-b border-slate-800">
          <h3 id="transfer-modal-title" className="font-bold text-slate-100">
            Backup &amp; Transfer Picks
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Copy this JSON configuration to carry your picks and adjusted spreads
          to your mobile device, or paste a previously saved JSON below to
          restore:
        </p>

        <textarea
          value={payload}
          onChange={(e) => onChangePayload(e.target.value)}
          className="w-full h-36 bg-slate-950 font-mono text-xs text-emerald-400 p-2.5 rounded border border-slate-700 focus:outline-none focus:border-indigo-500"
        />

        {importError && (
          <p className="text-xs text-rose-400 font-medium">{importError}</p>
        )}

        <div className="flex justify-between items-center pt-2 gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded font-medium border border-slate-700 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy to Clipboard
              </>
            )}
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onImport}
              className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-4 py-1.5 rounded cursor-pointer"
            >
              Import &amp; Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
