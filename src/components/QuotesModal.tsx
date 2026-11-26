import React, { useState } from 'react';
import {
  X,
  LogIn,
  LogOut,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  MessageCircle,
  ShieldCheck,
  Loader2,
  Save,
} from 'lucide-react';
import { useFirebase, QuoteStatus, SavedQuote } from '../context/FirebaseContext';
import { COMPANY_INFO } from '../data/siteData';

interface QuotesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STATUS_LABELS: Record<QuoteStatus, { label: string; badgeClass: string }> = {
  pendente: {
    label: 'Pendente',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  em_analise: {
    label: 'Em Análise',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  orcado: {
    label: 'Orçado',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  concluido: {
    label: 'Concluído',
    badgeClass: 'bg-emerald-600/20 text-emerald-200 border-emerald-400/40',
  },
  cancelado: {
    label: 'Cancelado',
    badgeClass: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
  },
};

export const QuotesModal: React.FC<QuotesModalProps> = ({ isOpen, onClose }) => {
  const {
    user,
    authReady,
    isAdmin,
    quotes,
    quotesLoading,
    authError,
    signInWithGoogle,
    signOutUser,
    cancelQuote,
    updateQuoteAdmin,
  } = useFirebase();

  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<QuoteStatus>('em_analise');
  const [adminNotes, setAdminNotes] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  if (!isOpen) return null;

  const formatTimestamp = (quote: SavedQuote) => {
    const date = quote.createdAt?.toDate?.();
    if (!date) return 'Agora';
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const openWhatsAppForQuote = (q: SavedQuote) => {
    const artLabel =
      q.hasArtwork === 'sim'
        ? 'Já possuo a arte pronta'
        : q.hasArtwork === 'preciso'
        ? 'Preciso que a Gráfica crie a arte'
        : 'Preciso de ajustes na minha arte atual';
    const text = encodeURIComponent(
      `*ACOMPANHAMENTO DE ORÇAMENTO - GRÁFICA VINIGOR*\n\n` +
        `👤 *Cliente:* ${q.clientName}\n` +
        `📱 *WhatsApp:* ${q.clientPhone}\n` +
        `📦 *Produto:* ${q.product} (${q.categoryName})\n` +
        `🔢 *Quantidade:* ${q.quantity}\n` +
        `📄 *Papel:* ${q.paper}\n` +
        `✨ *Acabamento:* ${q.finishing}\n` +
        `🎨 *Arte:* ${artLabel}\n` +
        (q.observations ? `📝 *Observações:* ${q.observations}\n` : '') +
        `\nGostaria de acompanhar este orçamento. Obrigado!`
    );
    window.open(`https://wa.me/${COMPANY_INFO.phoneClean}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const handleStartAdminEdit = (q: SavedQuote) => {
    setEditingQuoteId(q.id);
    setAdminStatus(q.status);
    setAdminNotes(q.adminNotes || '');
  };

  const handleSaveAdminEdit = async (quoteId: string) => {
    setSavingId(quoteId);
    try {
      await updateQuoteAdmin(quoteId, adminStatus, adminNotes);
      setEditingQuoteId(null);
    } finally {
      setSavingId(null);
    }
  };

  const handleCancelQuote = async (quoteId: string) => {
    setSavingId(quoteId);
    try {
      await cancelQuote(quoteId);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Meus Orçamentos"
    >
      <div className="bg-[#0f141c] border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-white truncate flex items-center gap-2">
                {isAdmin ? 'Painel de Orçamentos (Admin)' : 'Meus Orçamentos Salvos'}
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-md">
                    <ShieldCheck className="w-3 h-3" /> Admin
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {user
                  ? `Conectado como ${user.displayName || user.email}`
                  : 'Entre com sua conta Google para salvar e acompanhar orçamentos'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                title="Sair da conta"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {!authReady ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <span className="text-sm">Carregando sua sessão...</span>
            </div>
          ) : !user ? (
            <div className="py-10 text-center max-w-md mx-auto space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                <LogIn className="w-7 h-7" />
              </div>
              <h4 className="text-xl font-bold text-white">Acompanhe seus pedidos de orçamento</h4>
              <p className="text-sm text-slate-300 leading-relaxed">
                Ao entrar com sua conta Google, todos os orçamentos enviados pelo simulador ficam salvos automaticamente para consulta e acompanhamento de status.
              </p>
              {authError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}
              <button
                type="button"
                onClick={signInWithGoogle}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded-xl shadow-md transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Entrar com Google
              </button>
            </div>
          ) : quotesLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <span className="text-sm">Carregando orçamentos...</span>
            </div>
          ) : quotes.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <Clock className="w-10 h-10 text-slate-500 mx-auto" />
              <h4 className="text-lg font-bold text-white">Nenhum orçamento salvo ainda</h4>
              <p className="text-sm text-slate-400 max-w-sm mx-auto">
                Preencha o formulário na seção de orçamento abaixo e ele aparecerá aqui automaticamente.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {quotes.map((q) => {
                const statusInfo = STATUS_LABELS[q.status] || STATUS_LABELS.pendente;
                const isEditing = editingQuoteId === q.id;
                const isBusy = savingId === q.id;

                return (
                  <div
                    key={q.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm sm:text-base font-bold text-white">{q.product}</h4>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded-md border ${statusInfo.badgeClass}`}
                          >
                            {statusInfo.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {q.categoryName} • Qtd: <strong className="text-slate-200">{q.quantity}</strong> •{' '}
                          {formatTimestamp(q)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openWhatsAppForQuote(q)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </button>

                        {!isAdmin && q.status === 'pendente' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancelQuote(q.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancelar
                          </button>
                        )}

                        {isAdmin && !isEditing && (
                          <button
                            type="button"
                            onClick={() => handleStartAdminEdit(q)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors cursor-pointer"
                          >
                            Atualizar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300 bg-slate-950/60 p-3 rounded-lg border border-slate-800/80">
                      <div>
                        <span className="text-slate-400">Cliente:</span> {q.clientName} ({q.clientPhone})
                      </div>
                      <div>
                        <span className="text-slate-400">Papel:</span> {q.paper}
                      </div>
                      <div>
                        <span className="text-slate-400">Acabamento:</span> {q.finishing}
                      </div>
                      <div>
                        <span className="text-slate-400">Arte:</span>{' '}
                        {q.hasArtwork === 'sim'
                          ? 'Arte pronta'
                          : q.hasArtwork === 'preciso'
                          ? 'Criar arte'
                          : 'Ajustes na arte'}
                      </div>
                      {q.observations && (
                        <div className="sm:col-span-2 text-slate-300">
                          <span className="text-slate-400">Obs:</span> {q.observations}
                        </div>
                      )}
                    </div>

                    {q.adminNotes && !isEditing && (
                      <div className="flex items-start gap-2 text-xs bg-emerald-950/40 border border-emerald-500/25 rounded-lg p-3 text-emerald-200">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Retorno da Gráfica:</span> {q.adminNotes}
                        </div>
                      </div>
                    )}

                    {isAdmin && isEditing && (
                      <div className="pt-2 border-t border-slate-800 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={adminStatus}
                            onChange={(e) => setAdminStatus(e.target.value as QuoteStatus)}
                            className="p-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          >
                            <option value="pendente">Pendente</option>
                            <option value="em_analise">Em Análise</option>
                            <option value="orcado">Orçado</option>
                            <option value="concluido">Concluído</option>
                            <option value="cancelado">Cancelado</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Valor estimado ou prazo (opcional)"
                            value={adminNotes}
                            maxLength={500}
                            onChange={(e) => setAdminNotes(e.target.value)}
                            className="sm:col-span-2 p-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingQuoteId(null)}
                            className="px-3 py-1.5 text-xs text-slate-300 bg-slate-800 rounded-lg hover:bg-slate-700 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveAdminEdit(q.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            Salvar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
