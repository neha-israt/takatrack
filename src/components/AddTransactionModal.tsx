import React, { useState } from 'react';
import { Transaction, Wallet, WalletId, CategoryId, ExpensePreset } from '../types/finance';
import { CATEGORIES } from '../utils/formatters';
import { Plus, Edit2, Trash2, Settings2, Sparkles, Check } from 'lucide-react';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  wallets: Wallet[];
  initialType?: 'expense' | 'income';
  customPresets: ExpensePreset[];
  onCreatePreset: (preset: Omit<ExpensePreset, 'id' | 'isCustom'>) => void;
  onUpdatePreset: (id: string, preset: Omit<ExpensePreset, 'id' | 'isCustom'>) => void;
  onDeletePreset: (id: string) => void;
}

const BUILTIN_PRESETS: ExpensePreset[] = [
  { id: 'b_1', label: 'Rickshaw ৳60', amount: 60, category: 'transit', title: 'Rickshaw Ride', type: 'expense' },
  { id: 'b_2', label: 'Canteen Lunch ৳120', amount: 120, category: 'canteen', title: 'Campus Canteen Lunch', type: 'expense' },
  { id: 'b_3', label: 'Tong Cha ৳25', amount: 25, category: 'canteen', title: 'Tong Cha & Biscuit', type: 'expense' },
  { id: 'b_4', label: 'Photocopy ৳150', amount: 150, category: 'academics', title: 'Nilkhet Book & Prints', type: 'expense' },
  { id: 'b_5', label: 'Snacks ৳50', amount: 50, category: 'canteen', title: 'Evening Snacks', type: 'expense' },
  { id: 'b_6', label: 'Transport ৳40', amount: 40, category: 'transit', title: 'Bus / Laguna Fare', type: 'expense' },
  { id: 'b_7', label: 'Allowance ৳5,000', amount: 5000, category: 'allowance', title: 'Family Allowance Received', type: 'income' },
];

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  onAddTransaction,
  wallets,
  initialType = 'expense',
  customPresets,
  onCreatePreset,
  onUpdatePreset,
  onDeletePreset,
}) => {
  const [type, setType] = useState<'expense' | 'income'>(initialType);
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [walletId, setWalletId] = useState<WalletId>('bkash');
  const [category, setCategory] = useState<CategoryId>(initialType === 'income' ? 'allowance' : 'canteen');
  const [note, setNote] = useState('');

  // Preset management state
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetTitleInput, setPresetTitleInput] = useState('');
  const [presetAmountInput, setPresetAmountInput] = useState('');
  const [presetCategoryInput, setPresetCategoryInput] = useState<CategoryId>('canteen');
  const [presetTypeInput, setPresetTypeInput] = useState<'expense' | 'income'>('expense');

  if (!isOpen) return null;

  const handleApplyPreset = (preset: ExpensePreset) => {
    if (preset.type) {
      setType(preset.type);
    }
    setAmount(preset.amount.toString());
    setTitle(preset.title);
    setCategory(preset.category);
    if (preset.walletId) {
      setWalletId(preset.walletId);
    }
  };

  const handleSaveCustomPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(presetAmountInput);
    if (!parsedAmount || parsedAmount <= 0 || !presetTitleInput.trim()) return;

    const label = `${presetTitleInput.trim()} ৳${parsedAmount.toLocaleString('en-IN')}`;

    if (editingPresetId) {
      onUpdatePreset(editingPresetId, {
        label,
        amount: parsedAmount,
        title: presetTitleInput.trim(),
        category: presetCategoryInput,
        type: presetTypeInput,
      });
      setEditingPresetId(null);
    } else {
      onCreatePreset({
        label,
        amount: parsedAmount,
        title: presetTitleInput.trim(),
        category: presetCategoryInput,
        type: presetTypeInput,
      });
    }

    setPresetTitleInput('');
    setPresetAmountInput('');
  };

  const handleStartEdit = (p: ExpensePreset) => {
    setEditingPresetId(p.id);
    setPresetTitleInput(p.title);
    setPresetAmountInput(p.amount.toString());
    setPresetCategoryInput(p.category);
    setPresetTypeInput(p.type || 'expense');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0 || !title.trim()) return;

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toTimeString().slice(0, 5);

    onAddTransaction({
      title: title.trim(),
      amount: parsedAmount,
      type,
      category,
      walletId,
      date: dateStr,
      time: timeStr,
      note: note.trim() || undefined,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-xl font-bold text-slate-900">
              Log Student Transaction
            </h3>
            <p className="text-xs text-slate-500">
              Record daily campus micro-spends, canteen snacks, or received allowance
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 text-lg rounded-lg hover:bg-slate-100 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Expense vs Income Segmented Switch */}
        <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl my-4">
          <button
            type="button"
            onClick={() => {
              setType('expense');
              if (category === 'allowance' || category === 'tuition_income') {
                setCategory('canteen');
              }
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all ${
              type === 'expense'
                ? 'bg-white text-[#dc2626] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Expense (-)
          </button>
          <button
            type="button"
            onClick={() => {
              setType('income');
              setCategory('allowance');
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all ${
              type === 'income'
                ? 'bg-white text-[#059669] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Income (+)
          </button>
        </div>

        {/* Quick Presets for students */}
        <div className="mb-4 bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-[#059669]" />
              <span>Quick-Add Presets</span>
            </div>
            <button
              type="button"
              onClick={() => setIsManageModalOpen(!isManageModalOpen)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] hover:text-[#047857]"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{isManageModalOpen ? 'Hide Manager' : 'Manage Custom Presets'}</span>
            </button>
          </div>

          {/* Preset Management Drawer / Form */}
          {isManageModalOpen && (
            <div className="mb-3 p-3 bg-white rounded-xl border border-emerald-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  {editingPresetId ? 'Edit Custom Preset' : 'Create Custom Preset'}
                </span>
                {editingPresetId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPresetId(null);
                      setPresetTitleInput('');
                      setPresetAmountInput('');
                    }}
                    className="text-[10px] text-slate-500 underline"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <form onSubmit={handleSaveCustomPreset} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={presetTitleInput}
                    onChange={(e) => setPresetTitleInput(e.target.value)}
                    placeholder="Preset title (e.g. Photocopy)"
                    className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#059669]"
                    required
                  />
                  <input
                    type="number"
                    step="any"
                    value={presetAmountInput}
                    onChange={(e) => setPresetAmountInput(e.target.value)}
                    placeholder="Amount in ৳"
                    className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#059669]"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={presetCategoryInput}
                    onChange={(e) => setPresetCategoryInput(e.target.value as CategoryId)}
                    className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#059669]"
                  >
                    {Object.values(CATEGORIES).map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                  <select
                    value={presetTypeInput}
                    onChange={(e) => setPresetTypeInput(e.target.value as 'expense' | 'income')}
                    className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#059669]"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-lg shadow-sm"
                  >
                    {editingPresetId ? 'Update Preset' : 'Save New Preset'}
                  </button>
                </div>
              </form>

              {customPresets.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Your Saved Custom Presets
                  </span>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {customPresets.map((cp) => (
                      <div key={cp.id} className="flex items-center justify-between p-1.5 bg-slate-50 rounded-lg text-xs">
                        <span className="font-medium text-slate-700 truncate max-w-[200px]">{cp.label}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(cp)}
                            className="p-1 text-slate-400 hover:text-slate-700"
                            title="Edit"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePreset(cp.id)}
                            className="p-1 text-red-400 hover:text-red-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Preset Chips (Built-in + Custom) */}
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
            {customPresets.map((cp) => (
              <button
                key={cp.id}
                type="button"
                onClick={() => handleApplyPreset(cp)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 transition-colors inline-flex items-center gap-1 group"
              >
                <span>⭐ {cp.label}</span>
              </button>
            ))}
            {BUILTIN_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPreset(p)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount Input */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Amount in Taka (৳)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-black text-slate-400">
                ৳
              </span>
              <input
                type="number"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                autoFocus
                className="w-full h-13 pl-10 pr-4 text-2xl font-black text-slate-900 bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:outline-none focus:border-[#059669] focus:ring-3 focus:ring-[#059669]/20 transition-all tnum"
                required
              />
            </div>
          </div>

          {/* Description Title */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Title / Activity Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Canteen Khichuri, Rickshaw Nilkhet to Campus"
              className="w-full h-11 px-3.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#059669]"
              required
            />
          </div>

          {/* Wallet / Source Selector */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              {type === 'expense' ? 'Paid From (Wallet)' : 'Deposit Into (Wallet)'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {wallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWalletId(w.id)}
                  className={`p-2.5 rounded-xl border text-left text-xs transition-all ${
                    walletId === w.id
                      ? 'border-[#059669] bg-emerald-50/50 ring-2 ring-[#059669]/20 font-bold text-slate-900'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <span className="block font-bold truncate leading-tight">
                    {w.name}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    ৳{w.balance.toLocaleString('en-IN')}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Category Selector */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CategoryId)}
              className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            >
              {Object.values(CATEGORIES)
                .filter((c) => {
                  if (type === 'income') {
                    return c.id === 'tuition_income' || c.id === 'other';
                  }
                  return c.id !== 'transfer';
                })
                .map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
            </select>
          </div>

          {/* Note Input */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Additional Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Campus book print, snack with classmates"
              className="w-full h-10 px-3.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-md shadow-[#059669]/25 transition-all active:scale-[0.98]"
            >
              Confirm & Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
