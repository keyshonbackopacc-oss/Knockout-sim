import { useState } from 'react';
import { Check, Lock, Zap } from 'lucide-react';
import { FIGHTERS, FighterId } from '../shared/fighters';

interface RosterShopProps {
  currency: number;
  isCreatorAdmin: boolean;
  unlockedFighters: FighterId[];
  selectedFighterId: FighterId;
  onBuyOrEquip: (id: FighterId) => Promise<{ ok: boolean; message: string }>;
}

const STAT_ROWS: Array<{ key: keyof (typeof FIGHTERS)[0]['stats']; label: string }> = [
  { key: 'power', label: 'Power' },
  { key: 'speed', label: 'Speed' },
  { key: 'chin', label: 'Chin' },
  { key: 'stamina', label: 'Stamina' },
  { key: 'reach', label: 'Reach' },
];

export function RosterShop({
  currency,
  isCreatorAdmin,
  unlockedFighters,
  selectedFighterId,
  onBuyOrEquip,
}: RosterShopProps) {
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [busyId, setBusyId] = useState<FighterId | null>(null);

  const handleAction = async (id: FighterId) => {
    setBusyId(id);
    setFeedback(null);
    const res = await onBuyOrEquip(id);
    setFeedback({ text: res.message, ok: res.ok });
    setBusyId(null);
  };

  return (
    <section className="mx-auto w-full max-w-[1200px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h2 className="font-display text-4xl font-bold tracking-wide text-white">
            Fighter Roster
          </h2>
          <p className="mt-1.5 text-sm text-[#9BA3B0]">
            Each boxer carries a signature special ability and unique ring attributes.
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs text-[#8E98A8]">Available Purse</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#D8B566]">
            {isCreatorAdmin ? '∞ Unlimited' : `$${currency.toLocaleString()}`}
          </div>
          {isCreatorAdmin && (
            <div className="text-xs text-[#CBD2DC]">Creator Admin · All fighters unlocked</div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-5 border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-[#25A06E]/50 bg-[#25A06E]/10 text-[#E6F7F0]'
              : 'border-[#C82333]/50 bg-[#C82333]/10 text-[#FDE8EA]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {FIGHTERS.map((f) => {
          const owned = isCreatorAdmin || unlockedFighters.includes(f.id);
          const equipped = selectedFighterId === f.id;
          const canAfford = isCreatorAdmin || currency >= f.price;

          return (
            <article
              key={f.id}
              className={`flex flex-col border bg-[#11151C] transition-colors ${
                equipped ? 'border-[#D8B566]' : 'border-white/10 hover:border-white/25'
              }`}
            >
              {/* Portrait */}
              <div className="relative aspect-[3/4] max-h-[300px] w-full overflow-hidden bg-[#0A0D12]">
                <img
                  src={f.portraitUrl}
                  alt={`${f.name} portrait`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#11151C] via-[#11151C]/20 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4">
                  <div className="flex items-center gap-2 text-xs text-[#CBD2DC]">
                    <span>{f.division}</span>
                    <span aria-hidden="true">·</span>
                    <span>{f.stance}</span>
                    <span aria-hidden="true">·</span>
                    <span>{f.hometown}</span>
                  </div>
                  <h3 className="mt-0.5 font-display text-3xl font-bold tracking-wide text-white leading-none">
                    {f.name}
                  </h3>
                  <div className="mt-0.5 text-xs text-[#D8B566]">{f.nickname} — {f.style}</div>
                </div>
              </div>

              {/* Body */}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <p className="text-xs leading-relaxed text-[#9BA3B0]">{f.bio}</p>

                  {/* Signature Special Ability */}
                  <div className="mt-4 border-t border-white/10 pt-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <Zap className="h-3.5 w-3.5" style={{ color: f.special.accentHex }} />
                        {f.special.name}
                      </span>
                      <span className="text-[11px] text-[#9BA3B0]">{f.special.tagline}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#8E98A8]">
                      {f.special.description}
                    </p>
                  </div>

                  {/* Stats */}
                  <div className="mt-4 space-y-2 border-t border-white/10 pt-3.5">
                    {STAT_ROWS.map((s) => (
                      <div key={s.key} className="grid grid-cols-[62px_1fr_32px] items-center gap-2.5 text-xs">
                        <span className="text-[#9BA3B0]">{s.label}</span>
                        <div className="h-1.5 w-full bg-[#1E2430]">
                          <div
                            className="h-full"
                            style={{
                              width: `${f.stats[s.key]}%`,
                              backgroundColor: equipped ? '#D8B566' : '#C82333',
                            }}
                          />
                        </div>
                        <span className="text-right font-mono tabular-nums text-[#E6E9EF]">
                          {f.stats[s.key]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div className="font-mono text-sm font-semibold tabular-nums text-[#D8B566]">
                    {owned
                      ? equipped
                        ? 'Active'
                        : 'Owned'
                      : `$${f.price.toLocaleString()}`}
                  </div>
                  <button
                    onClick={() => handleAction(f.id)}
                    disabled={busyId === f.id || equipped || (!owned && !canAfford)}
                    className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      equipped
                        ? 'border border-[#D8B566]/50 bg-[#D8B566]/10 text-[#D8B566]'
                        : owned
                          ? 'bg-[#222836] text-white hover:bg-[#2F374A]'
                          : canAfford
                            ? 'bg-[#C82333] text-white hover:bg-[#A91C2A]'
                            : 'cursor-not-allowed bg-[#1A1F29] text-[#6A7382]'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Equipped
                      </>
                    ) : owned ? (
                      'Equip Fighter'
                    ) : !canAfford ? (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        Need Funds
                      </>
                    ) : (
                      `Sign Fighter`
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
