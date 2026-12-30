import { useState } from 'react';
import { Copy, Plus, Swords, Users } from 'lucide-react';
import { FighterProfile, LobbyRoomSummary, NetRoomSnapshot, getFighterById } from '../shared/fighters';

interface OnlineLobbyProps {
  connected: boolean;
  onlineCount: number;
  rooms: LobbyRoomSummary[];
  activeRoom: NetRoomSnapshot | null;
  error: string | null;
  playerName: string;
  selectedFighter: FighterProfile;
  onQuickMatch: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
}

export function OnlineLobby({
  connected,
  onlineCount,
  rooms,
  activeRoom,
  error,
  playerName,
  selectedFighter,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
}: OnlineLobbyProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  if (activeRoom && activeRoom.phase === 'waiting') {
    return (
      <section className="mx-auto flex w-full max-w-[780px] flex-col items-center px-6 py-16 text-center">
        <div className="text-xs tracking-wider text-[#9BA3B0]">Live Ring Ready</div>
        <h2 className="mt-2 font-display text-5xl font-bold tracking-wide text-white">
          Waiting for Opponent
        </h2>
        <p className="mt-3 max-w-md text-sm text-[#9BA3B0]">
          Share this room code with another player, or keep this screen open while Quick Match fills your corner.
        </p>

        <div className="mt-8 flex items-center gap-4 border border-white/15 bg-[#12161E] px-8 py-5">
          <div>
            <div className="text-[11px] text-[#8E98A8]">Room Code</div>
            <div className="font-mono text-4xl font-semibold tracking-[0.25em] text-[#D8B566]">
              {activeRoom.code}
            </div>
          </div>
          <button
            onClick={() => handleCopy(activeRoom.code)}
            className="flex items-center gap-1.5 border border-white/15 px-3.5 py-2 text-xs font-medium text-[#E6E9EF] hover:border-white/40"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="mt-6 text-xs text-[#9BA3B0]">
          Your corner: <span className="text-white">{playerName}</span> · {selectedFighter.name} ({selectedFighter.special.name})
        </div>

        <button
          onClick={onLeaveRoom}
          className="mt-8 border border-white/15 px-5 py-2.5 text-sm font-medium text-[#CBD2DC] hover:border-[#C82333] hover:text-white"
        >
          Cancel Room
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-[1160px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h2 className="font-display text-4xl font-bold tracking-wide text-white">
            Live Online Arena
          </h2>
          <p className="mt-1.5 text-sm text-[#9BA3B0]">
            Real-time WebSocket bouts with server-authoritative hits, dodges, and signature specials. Win purse: $850 (+$350 KO bonus).
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#CBD2DC]">
          <Users className="h-4 w-4 text-[#D8B566]" />
          <span className="font-mono tabular-nums text-white">{onlineCount}</span>
          <span>players online</span>
          <span aria-hidden="true">·</span>
          <span>{connected ? 'Connected' : 'Reconnecting'}</span>
        </div>
      </div>

      {error && (
        <div className="mt-5 border border-[#C82333]/50 bg-[#C82333]/10 px-4 py-3 text-sm text-[#FDE8EA]">
          {error}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.35fr]">
        {/* Matchmaking Actions */}
        <div className="space-y-6">
          <div className="border border-white/10 bg-[#11151C] p-6">
            <h3 className="font-display text-2xl font-bold tracking-wide text-white">
              Quick Match
            </h3>
            <p className="mt-1.5 text-sm text-[#9BA3B0]">
              Jump directly into the next open live ring fighting as <span className="text-white">{selectedFighter.name}</span>.
            </p>
            <button
              onClick={onQuickMatch}
              disabled={!connected}
              className="mt-5 flex w-full items-center justify-center gap-2 bg-[#C82333] px-5 py-3 text-sm font-semibold text-white hover:bg-[#A91C2A] disabled:opacity-45"
            >
              <Swords className="h-4 w-4" />
              Find Live Opponent
            </button>
          </div>

          <div className="border border-white/10 bg-[#11151C] p-6">
            <h3 className="font-display text-2xl font-bold tracking-wide text-white">
              Private Room
            </h3>
            <p className="mt-1.5 text-sm text-[#9BA3B0]">
              Host a private fight code for a friend or enter an existing 4-letter code.
            </p>
            <button
              onClick={onCreateRoom}
              disabled={!connected}
              className="mt-4 flex w-full items-center justify-center gap-2 border border-white/15 bg-[#19202B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#232B3A] disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              Create Private Room
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim().length >= 4) onJoinRoom(joinCode.trim().toUpperCase());
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                maxLength={4}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                className="flex-1 border border-white/15 bg-[#0A0D12] px-3 py-2 font-mono text-sm tracking-[0.2em] text-white placeholder:text-[#5B6472] focus:border-[#D8B566] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!connected || joinCode.trim().length < 4}
                className="bg-[#D8B566] px-5 py-2 text-sm font-semibold text-[#0B0D11] hover:bg-[#e3c57d] disabled:opacity-45"
              >
                Join
              </button>
            </form>
          </div>
        </div>

        {/* Open Rooms Browser */}
        <div className="border border-white/10 bg-[#11151C] p-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="font-display text-2xl font-bold tracking-wide text-white">
              Active Rings
            </h3>
            <span className="font-mono text-xs tabular-nums text-[#9BA3B0]">
              {rooms.length} open
            </span>
          </div>

          {rooms.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm text-[#9BA3B0]">No active rings right now.</p>
              <p className="mt-1 text-xs text-[#6E7787]">
                Create a room or click Find Live Opponent to open the first bout.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {rooms.map((r) => {
                const hf = getFighterById(r.hostFighterId);
                return (
                  <div key={r.code} className="flex items-center justify-between gap-4 py-4">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <span>{r.hostName}</span>
                        <span className="font-mono text-xs text-[#D8B566]">{r.code}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-[#9BA3B0]">
                        {hf.name} · {hf.division} · {r.players}/2 fighters
                      </div>
                    </div>
                    <button
                      onClick={() => onJoinRoom(r.code)}
                      disabled={r.status !== 'waiting'}
                      className="bg-[#C82333] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A91C2A] disabled:bg-[#222836] disabled:text-[#7E8796]"
                    >
                      {r.status === 'waiting' ? 'Join Fight' : 'In Bout'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
