import React, { useState } from 'react';
import { Wallet, WalletId } from '../types/finance';
import { calculateCashOutFee, formatTaka } from '../utils/formatters';
import { ArrowRightLeft } from 'lucide-react';

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallets: Wallet[];
  onTransferFunds: (
    fromWalletId: WalletId,
    toWalletId: WalletId,
    amount: number,
    feeDeducted: number,
    note: string
  ) => void;
  defaultSourceWalletId?: WalletId;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  onClose,
  wallets,
  onTransferFunds,
  defaultSourceWalletId = 'bkash',
}) => {
  const [fromWalletId, setFromWalletId] = useState<WalletId>(defaultSourceWalletId);
  const [toWalletId, setToWalletId] = useState<WalletId>('cash');
  const [amount, setAmount] = useState('');
  const [includeFee, setIncludeFee] = useState(true);

  if (!isOpen) return null;

  const parsedAmount = parseFloat(amount) || 0;
  const fromWallet = wallets.find((w) => w.id === fromWalletId);
  const toWallet = wallets.find((w) => w.id === toWalletId);

  // Check if cashout fee applies (e.g. MFS to Cash)
  const isMfsToCash =
    (fromWalletId === 'bkash' || fromWalletId === 'nagad' || fromWalletId === 'rocket') &&
    toWalletId === 'cash';

  const fee =
    isMfsToCash && includeFee
      ? calculateCashOutFee(parsedAmount, fromWalletId as 'bkash' | 'nagad' | 'rocket')
      : 0;

  const totalDeduction = parsedAmount + fee;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0) return;
    if (fromWalletId === toWalletId) {
      alert('Source and destination wallets must be different.');
      return;
    }
    if (fromWallet && totalDeduction > fromWallet.balance) {
      alert(`Insufficient balance in ${fromWallet.name}. Total deduction required: ${formatTaka(totalDeduction)}`);
      return;
    }

    const note = `Transferred ${formatTaka(parsedAmount)} from ${fromWallet?.name} to ${toWallet?.name}${
      fee > 0 ? ` (MFS cash-out fee: ${formatTaka(fee)})` : ''
    }`;

    onTransferFunds(fromWalletId, toWalletId, parsedAmount, fee, note);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#059669] flex items-center justify-center">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Move Student Funds
              </h3>
              <p className="text-xs text-slate-500">
                Inter-wallet transfer, ATM cash-in & MFS agent cash-out
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 text-lg"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          {/* From Wallet */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              From Wallet (Source)
            </label>
            <select
              value={fromWalletId}
              onChange={(e) => setFromWalletId(e.target.value as WalletId)}
              className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} (Balance: {formatTaka(w.balance)})
                </option>
              ))}
            </select>
          </div>

          {/* To Wallet */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              To Wallet (Destination)
            </label>
            <select
              value={toWalletId}
              onChange={(e) => setToWalletId(e.target.value as WalletId)}
              className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            >
              {wallets
                .filter((w) => w.id !== fromWalletId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} (Balance: {formatTaka(w.balance)})
                  </option>
                ))}
            </select>
          </div>

          {/* Amount */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Transfer Amount in Taka (৳)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-black text-slate-400">
                ৳
              </span>
              <input
                type="number"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full h-12 pl-9 pr-3 text-xl font-black bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#059669] tnum"
                required
              />
            </div>
          </div>

          {/* MFS Cash-out Fee Simulation */}
          {isMfsToCash && parsedAmount > 0 && (
            <div className="p-3.5 rounded-2xl bg-[#faf8ff] border border-slate-200 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-semibold">
                  MFS Cash-Out Charge:
                </span>
                <span className="font-bold text-[#dc2626] tnum">
                  +{formatTaka(fee)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 font-bold">
                <span className="text-slate-900">Total Deducted from {fromWallet?.name}:</span>
                <span className="text-slate-900 tnum">{formatTaka(totalDeduction)}</span>
              </div>
              <div className="flex items-center justify-between font-bold">
                <span className="text-[#059669]">Added to Cash in Hand:</span>
                <span className="text-[#059669] tnum">+{formatTaka(parsedAmount)}</span>
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857]"
            >
              Complete Transfer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
