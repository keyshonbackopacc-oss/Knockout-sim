import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Check, Lock, LogOut, Music, Play, Trophy, Upload, User, Zap } from 'lucide-react';
import {
  DIFFICULTIES,
  DifficultyId,
  FIGHTERS,
  FighterId,
  NetFightEvent,
  NetRoomSnapshot,
  getFighterById,
} from './shared/fighters';
import { BoutResultPayload } from './game/BoxingEngine';
import { boxingAudio } from './game/audio';
import { usePlayerAccount } from './hooks/usePlayerAccount';
import { useMultiplayer } from './hooks/useMultiplayer';
import { FightArenaView } from './components/FightArenaView';
import { RosterShop } from './components/RosterShop';
import { OnlineLobby } from './components/OnlineLobby';
import {
  OfflineIndicator,
  PWAInstallButton,
  RotateLandscapePrompt,
} from './components/PWAInstallButton';
import { lockLandscapeOrientation } from './hooks/usePWAInstall';

type Tab = 'fight' | 'online' | 'fighters' | 'history';

interface PostBoutSummary {
  result: BoutResultPayload;
  purseEarned: number;
}

export default function App() {
  const account = usePlayerAccount();
  const [tab, setTab] = useState<Tab>('fight');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('contender');
  const [inOfflineBout, setInOfflineBout] = useState(false);
  const [postBout, setPostBout] = useState<PostBoutSummary | null>(null);
  const [latestSnapshot, setLatestSnapshot] = useState<NetRoomSnapshot | null>(null);
  const [latestEvent, setLatestEvent] = useState<NetFightEvent | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [menuRosterNote, setMenuRosterNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [menuBusyFighter, setMenuBusyFighter] = useState<FighterId | null>(null);
  const [trackName, setTrackName] = useState<string | null>(() => boxingAudio.getCustomTrackName());
  const [hasTrackLoaded, setHasTrackLoaded] = useState(() => boxingAudio.hasCustomTrack());
  const [musicVol, setMusicVol] = useState(() => boxingAudio.getMusicVolume());
  const musicFileRef = useRef<HTMLInputElement | null>(null);

  const handleMenuPickFighter = async (id: FighterId) => {
    setMenuBusyFighter(id);
    setMenuRosterNote(null);
    const res = await account.buyOrEquipFighter(id);
    setMenuRosterNote({ text: res.message, ok: res.ok });
    setMenuBusyFighter(null);
  };

  const handlePickMenuTrack = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    boxingAudio.unlock();
    const name = boxingAudio.loadCustomTrackFile(file);
    setTrackName(name);
    setHasTrackLoaded(true);
    e.target.value = '';
  };

  const handleNetSnapshot = useCallback((snap: NetRoomSnapshot) => {
    setLatestSnapshot(snap);
  }, []);

  const handleNetEvent = useCallback((ev: NetFightEvent) => {
    setLatestEvent(ev);
  }, []);

  const mp = useMultiplayer(handleNetSnapshot, handleNetEvent);

  const selectedFighter = getFighterById(account.profile.selectedFighterId);
  const activeDifficulty = DIFFICULTIES.find((d) => d.id === selectedDifficulty) ?? DIFFICULTIES[1];
  const onlineBoutActive = Boolean(
    mp.activeRoom &&
      mp.activeRoom.fighters[1] &&
      mp.activeRoom.phase !== 'waiting' &&
      !postBout,
  );

  useEffect(() => {
    lockLandscapeOrientation();
  }, []);

  useEffect(() => {
    if (onlineBoutActive) {
      setInOfflineBout(false);
    }
  }, [onlineBoutActive]);

  const handleBoutEnded = useCallback(
    async (res: BoutResultPayload) => {
      const purseEarned = await account.recordBoutResult(res);
      setPostBout({ result: res, purseEarned });
    },
    [account],
  );

  const exitBout = useCallback(() => {
    setInOfflineBout(false);
    setPostBout(null);
    if (mp.activeRoom) mp.leaveRoom();
  }, [mp]);

  // Active 3D Offline Fight View
  if (inOfflineBout) {
    const oppFighter = getFighterById(activeDifficulty.opponentFighterId);
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-[#07090E]">
        <FightArenaView
          mode="offline"
          playerName={account.profile.displayName}
          playerFighter={selectedFighter}
          opponentName={oppFighter.name}
          opponentFighter={oppFighter}
          difficulty={activeDifficulty}
          onBoutEnded={handleBoutEnded}
          onExit={exitBout}
        />
        {postBout && (
          <PostBoutOverlay
            summary={postBout}
            isCreatorAdmin={account.isCreatorAdmin}
            onRematch={() => {
              setPostBout(null);
              setInOfflineBout(false);
              window.setTimeout(() => setInOfflineBout(true), 20);
            }}
            onReturn={() => {
              setPostBout(null);
              setInOfflineBout(false);
            }}
          />
        )}
      </div>
    );
  }

  // Active 3D Live Online PvP View
  if (mp.activeRoom && mp.activeRoom.fighters[1] && mp.activeRoom.phase !== 'waiting') {
    const oppState = mp.activeRoom.fighters.find((f) => f && f.id !== mp.playerId) ?? mp.activeRoom.fighters[1];
    const oppFighter = getFighterById(oppState?.fighterId);
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-[#07090E]">
        <FightArenaView
          mode="online"
          playerName={account.profile.displayName}
          playerFighter={selectedFighter}
          opponentName={oppState?.name ?? oppFighter.name}
          opponentFighter={oppFighter}
          online={{
            myPlayerId: mp.playerId ?? '',
            sendMove: mp.sendMove,
            sendPunch: mp.sendPunch,
            sendSpecial: mp.sendSpecial,
            sendRecover: mp.sendRecover,
          }}
          latestSnapshot={latestSnapshot}
          latestEvent={latestEvent}
          onBoutEnded={handleBoutEnded}
          onExit={exitBout}
        />
        {postBout && (
          <PostBoutOverlay
            summary={postBout}
            isCreatorAdmin={account.isCreatorAdmin}
            onRematch={() => {
              setPostBout(null);
              mp.leaveRoom();
              setTab('online');
            }}
            onReturn={exitBout}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#090B0F] text-[#F1F3F5]"
      onPointerDown={() => lockLandscapeOrientation()}
    >
      <OfflineIndicator />
      <RotateLandscapePrompt />
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-white/10 bg-[#090B0F]/95 px-6 py-4 md:px-10">
        <button
          onClick={() => setTab('fight')}
          className="font-display text-2xl font-bold tracking-[0.08em] text-white whitespace-nowrap shrink-0"
        >
          RINGSIDE
        </button>

        <nav className="flex items-center gap-6 text-sm font-medium text-[#9BA3B0]">
          {([
            ['fight', 'Fight'],
            ['online', 'Online'],
            ['fighters', 'Fighters'],
            ['history', 'History'],
          ] as Array<[Tab, string]>).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`border-b-2 pb-0.5 transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'border-[#C82333] text-white'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
          <div className="hidden text-right sm:block">
            <div className="font-mono text-sm font-semibold tabular-nums text-[#D8B566]">
              {account.isCreatorAdmin ? '∞ Unlimited' : `$${account.profile.currency.toLocaleString()}`}
            </div>
          </div>

          {account.user ? (
            <button
              onClick={() => account.signOutUser()}
              className="flex items-center gap-2 border border-white/15 px-3.5 py-2 text-xs font-semibold text-[#E6E9EF] hover:border-white/40 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          ) : (
            <button
              onClick={() => account.signInWithGoogle()}
              disabled={account.authBusy}
              className="flex items-center gap-2 bg-[#C82333] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A91C2A] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <User className="h-3.5 w-3.5" />
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Main Content Views */}
      {tab === 'fight' && (
        <main className="mx-auto w-full max-w-[1200px] px-6 py-10 md:py-12">
          {account.authError && (
            <div className="mb-6 border border-[#C82333]/50 bg-[#C82333]/10 px-4 py-2.5 text-xs text-[#FDE8EA]">
              {account.authError}
            </div>
          )}

          {/* Hero Split */}
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-[1.15fr_0.85fr]">
            {/* Left: Fight Setup & Difficulty Selector */}
            <div className="flex flex-col justify-between border border-white/10 bg-[#11151C] p-7 md:p-9">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA3B0]">
                  <span>First-Person 3D Boxing</span>
                  <span aria-hidden="true">·</span>
                  <span>Online & Offline</span>
                  {account.isCreatorAdmin && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#D8B566]">Creator Admin</span>
                    </>
                  )}
                </div>

                <h1 className="mt-3 font-display text-5xl font-bold leading-[0.95] tracking-wide text-white md:text-6xl text-balance">
                  Step inside the ropes and earn your purse.
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#9BA3B0]">
                  Box live opponents online over real-time WebSockets or sharpen your timing against four AI tiers to earn fight money and sign championship fighters.
                </p>

                {/* Ring Name Inline Editor */}
                <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-[#9BA3B0]">
                  <span>Corner Name:</span>
                  {editingName ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        account.renameDisplayName(nameDraft);
                        setEditingName(false);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={28}
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        className="border border-white/20 bg-[#0A0D12] px-2.5 py-1 text-xs text-white focus:border-[#D8B566] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="bg-[#D8B566] px-2.5 py-1 text-xs font-semibold text-[#0B0D11]"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <button
                      onClick={() => {
                        setNameDraft(account.profile.displayName);
                        setEditingName(true);
                      }}
                      className="font-semibold text-white underline decoration-white/25 underline-offset-4 hover:decoration-[#D8B566]"
                    >
                      {account.profile.displayName}
                    </button>
                  )}
                </div>

                {/* Offline AI Difficulty Tier Selector */}
                <div className="mt-7">
                  <div className="text-xs font-semibold tracking-wide text-[#CBD2DC]">
                    Select AI Difficulty
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {DIFFICULTIES.map((d) => {
                      const active = d.id === selectedDifficulty;
                      return (
                        <button
                          key={d.id}
                          onClick={() => setSelectedDifficulty(d.id)}
                          className={`border p-3 text-left transition-colors ${
                            active
                              ? 'border-[#C82333] bg-[#C82333]/12'
                              : 'border-white/10 bg-[#0C0F15] hover:border-white/25'
                          }`}
                        >
                          <div className="font-display text-xl font-bold text-white leading-tight">
                            {d.label}
                          </div>
                          <div className="mt-1 font-mono text-xs tabular-nums text-[#D8B566]">
                            ${d.winPurse} win
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    setPostBout(null);
                    setInOfflineBout(true);
                  }}
                  className="flex items-center gap-2 bg-[#C82333] px-7 py-3.5 text-sm font-semibold text-white hover:bg-[#A91C2A]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Fight AI ({activeDifficulty.label})
                </button>
                <button
                  onClick={() => setTab('online')}
                  className="border border-white/15 bg-[#171C26] px-6 py-3.5 text-sm font-semibold text-white hover:border-white/35"
                >
                  Play Online Live ({mp.onlineCount})
                </button>
              </div>
            </div>

            {/* Right: Equipped Fighter Showcase */}
            <div className="relative flex min-h-[440px] flex-col overflow-hidden border border-white/10 bg-[#0D1016]">
              <img
                src={selectedFighter.portraitUrl}
                alt={selectedFighter.name}
                referrerPolicy="no-referrer"
                className="h-full w-full flex-1 object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090B0F] via-[#090B0F]/35 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6">
                <div className="text-xs text-[#D8B566]">
                  Equipped Fighter · {selectedFighter.division}
                </div>
                <div className="mt-0.5 font-display text-4xl font-bold text-white leading-none">
                  {selectedFighter.name}
                </div>
                <div className="mt-3 flex items-center justify-between gap-4 border-t border-white/15 pt-3">
                  <div className="flex items-center gap-2 text-xs text-[#E6E9EF]">
                    <Zap className="h-3.5 w-3.5" style={{ color: selectedFighter.special.accentHex }} />
                    <span className="font-semibold">{selectedFighter.special.name}</span>
                    <span className="text-[#9BA3B0]">· {selectedFighter.special.tagline}</span>
                  </div>
                  <button
                    onClick={() => setTab('fighters')}
                    className="text-xs font-semibold text-[#D8B566] hover:underline whitespace-nowrap"
                  >
                    Switch Fighter
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Main Menu Characters Strip (All 6 Fighters) */}
          <section className="mt-8 border-t border-white/10 pt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl font-bold tracking-wide text-white">
                  Fighters
                </h2>
                <p className="mt-0.5 text-xs text-[#9BA3B0]">
                  Tap any boxer to equip or sign with your fight purse.
                </p>
              </div>
              <button
                onClick={() => setTab('fighters')}
                className="text-xs font-semibold text-[#D8B566] hover:underline whitespace-nowrap"
              >
                Full Stats & Bios
              </button>
            </div>

            {menuRosterNote && (
              <div
                className={`mt-3 border px-3.5 py-2 text-xs ${
                  menuRosterNote.ok
                    ? 'border-[#25A06E]/50 bg-[#25A06E]/10 text-[#E6F7F0]'
                    : 'border-[#C82333]/50 bg-[#C82333]/10 text-[#FDE8EA]'
                }`}
              >
                {menuRosterNote.text}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {FIGHTERS.map((f) => {
                const owned = account.isCreatorAdmin || account.profile.unlockedFighters.includes(f.id);
                const equipped = account.profile.selectedFighterId === f.id;
                const busy = menuBusyFighter === f.id;
                return (
                  <button
                    key={f.id}
                    disabled={busy}
                    onClick={() => handleMenuPickFighter(f.id)}
                    className={`group flex flex-col overflow-hidden border bg-[#11151C] text-left transition-colors disabled:opacity-60 ${
                      equipped
                        ? 'border-[#D8B566]'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#0A0D12]">
                      <img
                        src={f.portraitUrl}
                        alt={f.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#11151C] via-transparent to-transparent" />
                      {equipped && (
                        <div className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#D8B566] text-[#0B0D11]">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </div>
                      )}
                      {!owned && (
                        <div className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-[#CBD2DC]">
                          <Lock className="h-2.5 w-2.5" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-2.5">
                      <div>
                        <div className="truncate font-display text-base font-bold leading-tight text-white">
                          {f.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-[#9BA3B0]">
                          <Zap className="h-2.5 w-2.5 shrink-0" style={{ color: f.special.accentHex }} />
                          <span className="truncate">{f.special.name}</span>
                        </div>
                      </div>
                      <div className="mt-2 font-mono text-[10px] font-semibold tabular-nums">
                        {equipped ? (
                          <span className="text-[#D8B566]">Equipped</span>
                        ) : owned ? (
                          <span className="text-[#CBD2DC]">Tap to Equip</span>
                        ) : (
                          <span className="text-[#D8B566]">${f.price.toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Fight Music Player (Supports local Untouchable MP3 + built-in walkout beat) */}
          <section className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-white/10 bg-[#11151C] px-5 py-4">
            <input
              ref={musicFileRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={handlePickMenuTrack}
            />
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-white/15 bg-[#0A0D12] text-[#D8B566]">
                <Music className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">
                  {hasTrackLoaded && trackName
                    ? `Fight Track: ${trackName}`
                    : 'Fight Music: Untouchable — NBA YoungBoy (Load your audio file)'}
                </div>
                <div className="text-xs text-[#9BA3B0]">
                  {hasTrackLoaded
                    ? 'Plays automatically on loop during every fight.'
                    : trackName
                      ? `Last loaded "${trackName}" — tap Load Song to re-select it, or use the built-in walkout beat.`
                      : 'Tap Load Song to pick your Untouchable MP3 from your device, or fight with the built-in walkout beat.'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#9BA3B0]">Vol</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={musicVol}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMusicVol(v);
                    boxingAudio.setMusicVolume(v);
                  }}
                  className="h-1 w-20 accent-[#D8B566]"
                />
                <span className="w-8 font-mono text-[11px] tabular-nums text-[#CBD2DC]">
                  {Math.round(musicVol * 100)}%
                </span>
              </div>
              <button
                onClick={() => musicFileRef.current?.click()}
                className="flex items-center gap-1.5 bg-[#C82333] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#A91C2A]"
              >
                <Upload className="h-3.5 w-3.5" />
                Load Song
              </button>
              {hasTrackLoaded && (
                <button
                  onClick={() => {
                    boxingAudio.clearCustomTrack();
                    setTrackName(null);
                    setHasTrackLoaded(false);
                  }}
                  className="border border-white/15 px-3 py-2 text-xs font-semibold text-[#CBD2DC] hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </section>

          {/* 4-Column Career KPI Strip */}
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-6 md:grid-cols-4">
            <div className="border border-white/10 bg-[#11151C] p-5">
              <div className="text-xs text-[#8E98A8]">Fight Purse</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#D8B566]">
                {account.isCreatorAdmin ? '∞ Unlimited' : `$${account.profile.currency.toLocaleString()}`}
              </div>
            </div>
            <div className="border border-white/10 bg-[#11151C] p-5">
              <div className="text-xs text-[#8E98A8]">Career Record</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                {account.profile.wins}W - {account.profile.losses}L
              </div>
            </div>
            <div className="border border-white/10 bg-[#11151C] p-5">
              <div className="text-xs text-[#8E98A8]">Knockouts</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                {account.profile.kos}
              </div>
            </div>
            <div className="border border-white/10 bg-[#11151C] p-5">
              <div className="text-xs text-[#8E98A8]">Fighters Signed</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                {account.isCreatorAdmin ? '6 / 6' : `${account.profile.unlockedFighters.length} / 6`}
              </div>
            </div>
          </div>
        </main>
      )}

      {tab === 'online' && (
        <OnlineLobby
          connected={mp.connected}
          onlineCount={mp.onlineCount}
          rooms={mp.rooms}
          activeRoom={mp.activeRoom}
          error={mp.error}
          playerName={account.profile.displayName}
          selectedFighter={selectedFighter}
          onQuickMatch={() => mp.quickMatch(account.profile.displayName, selectedFighter.id)}
          onCreateRoom={() => mp.createRoom(account.profile.displayName, selectedFighter.id)}
          onJoinRoom={(code) => mp.joinRoom(code, account.profile.displayName, selectedFighter.id)}
          onLeaveRoom={mp.leaveRoom}
        />
      )}

      {tab === 'fighters' && (
        <RosterShop
          currency={account.profile.currency}
          isCreatorAdmin={account.isCreatorAdmin}
          unlockedFighters={account.profile.unlockedFighters}
          selectedFighterId={account.profile.selectedFighterId}
          onBuyOrEquip={account.buyOrEquipFighter}
        />
      )}

      {tab === 'history' && (
        <section className="mx-auto w-full max-w-[1000px] px-6 py-10">
          <div className="border-b border-white/10 pb-5">
            <h2 className="font-display text-4xl font-bold tracking-wide text-white">
              Bout History
            </h2>
            <p className="mt-1 text-sm text-[#9BA3B0]">
              Recent offline and live online results with earned purses.
            </p>
          </div>

          {account.matches.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#9BA3B0]">
              No completed bouts yet. Step into the ring to build your record.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-white/10 border border-white/10 bg-[#11151C]">
              {account.matches.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <span className={m.result === 'win' ? 'text-[#25A06E]' : 'text-[#C82333]'}>
                        {m.result === 'win' ? 'WIN' : 'LOSS'}
                      </span>
                      <span>vs {m.opponentName}</span>
                      <span className="text-xs font-normal text-[#9BA3B0]">· {m.method}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#8E98A8]">
                      {m.mode === 'online' ? 'Live Online' : `AI ${m.difficulty}`} · Round {m.rounds} · {getFighterById(m.playerFighterId).name}
                    </div>
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-[#D8B566]">
                    +${m.purseEarned.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function PostBoutOverlay({
  summary,
  isCreatorAdmin,
  onRematch,
  onReturn,
}: {
  summary: PostBoutSummary;
  isCreatorAdmin: boolean;
  onRematch: () => void;
  onReturn: () => void;
}) {
  const { result, purseEarned } = summary;
  const win = result.result === 'win';
  const acc = result.thrown > 0 ? Math.round((result.landed / result.thrown) * 100) : 0;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/78 px-5">
      <div className="w-full max-w-md border border-white/15 bg-[#11151C] p-8 text-center">
        <Trophy className={`mx-auto h-9 w-9 ${win ? 'text-[#D8B566]' : 'text-[#9BA3B0]'}`} />
        <h2 className="mt-3 font-display text-5xl font-bold tracking-wide text-white">
          {win ? 'Victory' : 'Defeat'}
        </h2>
        <div className="mt-1 text-xs tracking-wider text-[#9BA3B0]">
          {result.method} · Round {result.rounds} · vs {result.opponentName}
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-center">
          <div>
            <div className="text-[11px] text-[#8E98A8]">Purse</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#D8B566]">
              {isCreatorAdmin ? '∞' : `+$${purseEarned.toLocaleString()}`}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8E98A8]">Landed</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
              {result.landed}/{result.thrown}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8E98A8]">Accuracy</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
              {acc}%
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={onRematch}
            className="bg-[#C82333] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#A91C2A]"
          >
            {result.mode === 'online' ? 'Find Next Bout' : 'Rematch'}
          </button>
          <button
            onClick={onReturn}
            className="border border-white/15 px-5 py-2.5 text-sm font-semibold text-[#CBD2DC] hover:text-white"
          >
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
