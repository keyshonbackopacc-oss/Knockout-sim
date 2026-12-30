import { useCallback, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DIFFICULTY_MAP,
  FIGHTERS,
  FighterId,
  ONLINE_KO_BONUS,
  ONLINE_LOSS_PURSE,
  ONLINE_WIN_PURSE,
  getFighterById,
  isCreatorAdminEmail,
} from '../shared/fighters';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from '../firebase';
import { BoutResultPayload } from '../game/BoxingEngine';
import { boxingAudio } from '../game/audio';

export interface PlayerProfileState {
  uid: string;
  displayName: string;
  currency: number;
  unlockedFighters: FighterId[];
  selectedFighterId: FighterId;
  wins: number;
  losses: number;
  kos: number;
  matchesPlayed: number;
}

export interface MatchHistoryItem {
  id: string;
  mode: 'offline' | 'online';
  difficulty: string;
  opponentName: string;
  playerFighterId: FighterId;
  result: 'win' | 'loss' | 'draw';
  method: string;
  purseEarned: number;
  rounds: number;
  createdAtMs: number;
}

const LOCAL_STORAGE_KEY = 'ringside_local_profile_v1';
const LOCAL_MATCHES_KEY = 'ringside_local_matches_v1';

const DEFAULT_LOCAL_PROFILE: PlayerProfileState = {
  uid: 'guest',
  displayName: 'Guest Boxer',
  currency: 250,
  unlockedFighters: ['marcus_cole'],
  selectedFighterId: 'marcus_cole',
  wins: 0,
  losses: 0,
  kos: 0,
  matchesPlayed: 0,
};

function loadLocalProfile(): PlayerProfileState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCAL_PROFILE;
    const parsed = JSON.parse(raw) as Partial<PlayerProfileState>;
    return {
      ...DEFAULT_LOCAL_PROFILE,
      ...parsed,
      unlockedFighters: Array.isArray(parsed.unlockedFighters) && parsed.unlockedFighters.length > 0
        ? (parsed.unlockedFighters as FighterId[])
        : ['marcus_cole'],
    };
  } catch {
    return DEFAULT_LOCAL_PROFILE;
  }
}

function loadLocalMatches(): MatchHistoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_MATCHES_KEY);
    return raw ? (JSON.parse(raw) as MatchHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function usePlayerAccount() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<PlayerProfileState>(() => loadLocalProfile());
  const [matches, setMatches] = useState<MatchHistoryItem[]>(() => loadLocalMatches());
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isCreatorAdmin = Boolean(user && isCreatorAdminEmail(user.email, user.emailVerified));

  const persistLocal = useCallback((next: PlayerProfileState) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage failure
    }
  }, []);

  const loadCloudProfile = useCallback(async (u: User) => {
    const adminFlag = isCreatorAdminEmail(u.email, u.emailVerified);
    const docRef = doc(db, 'users', u.uid);
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const d = snap.data();
        const loaded: PlayerProfileState = {
          uid: u.uid,
          displayName: String(d.displayName || u.displayName || 'Contender').slice(0, 48),
          currency: adminFlag ? 999999999 : Number(d.currency || 0),
          unlockedFighters: adminFlag
            ? FIGHTERS.map((f) => f.id)
            : (Array.isArray(d.unlockedFighters) && d.unlockedFighters.length > 0
                ? (d.unlockedFighters as FighterId[])
                : ['marcus_cole']),
          selectedFighterId: (d.selectedFighterId as FighterId) || 'marcus_cole',
          wins: Number(d.wins || 0),
          losses: Number(d.losses || 0),
          kos: Number(d.kos || 0),
          matchesPlayed: Number(d.matchesPlayed || 0),
        };
        setProfile(loaded);
      } else {
        const initial: PlayerProfileState = {
          uid: u.uid,
          displayName: (u.displayName || 'Contender').slice(0, 48),
          currency: adminFlag ? 999999999 : 250,
          unlockedFighters: adminFlag ? FIGHTERS.map((f) => f.id) : ['marcus_cole'],
          selectedFighterId: 'marcus_cole',
          wins: 0,
          losses: 0,
          kos: 0,
          matchesPlayed: 0,
        };
        await setDoc(docRef, {
          ...initial,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile(initial);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${u.uid}`);
    }

    // Load recent match history
    try {
      const mq = query(
        collection(db, 'matches'),
        where('ownerId', '==', u.uid),
        orderBy('createdAt', 'desc'),
        limit(20),
      );
      const res = await getDocs(mq);
      const items: MatchHistoryItem[] = res.docs.map((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
        return {
          id: docSnap.id,
          mode: d.mode === 'online' ? 'online' : 'offline',
          difficulty: String(d.difficulty || 'rookie'),
          opponentName: String(d.opponentName || 'Opponent'),
          playerFighterId: (d.playerFighterId as FighterId) || 'marcus_cole',
          result: d.result === 'win' ? 'win' : 'loss',
          method: String(d.method || 'DEC'),
          purseEarned: Number(d.purseEarned || 0),
          rounds: Number(d.rounds || 1),
          createdAtMs: ts,
        };
      });
      setMatches(items);
    } catch {
      // Index may still be building on first boot; fall back quietly without blocking play
      setMatches([]);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        loadCloudProfile(u).catch((err) => {
          console.error('Cloud profile load issue:', err);
        });
      } else {
        setProfile(loadLocalProfile());
        setMatches(loadLocalMatches());
      }
    });
    return unsub;
  }, [loadCloudProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const buyOrEquipFighter = useCallback(
    async (fighterId: FighterId): Promise<{ ok: boolean; message: string }> => {
      const fighter = getFighterById(fighterId);
      const alreadyOwned = isCreatorAdmin || profile.unlockedFighters.includes(fighterId);

      if (alreadyOwned) {
        const next: PlayerProfileState = { ...profile, selectedFighterId: fighterId };
        setProfile(next);
        if (user) {
          try {
            await updateDoc(doc(db, 'users', user.uid), {
              selectedFighterId: fighterId,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
          }
        } else {
          persistLocal(next);
        }
        return { ok: true, message: `${fighter.name} equipped.` };
      }

      if (profile.currency < fighter.price) {
        return { ok: false, message: `Need $${(fighter.price - profile.currency).toLocaleString()} more to sign ${fighter.name}.` };
      }

      const nextCurrency = isCreatorAdmin ? 999999999 : profile.currency - fighter.price;
      const nextUnlocked = Array.from(new Set([...profile.unlockedFighters, fighterId])) as FighterId[];
      const next: PlayerProfileState = {
        ...profile,
        currency: nextCurrency,
        unlockedFighters: nextUnlocked,
        selectedFighterId: fighterId,
      };
      setProfile(next);
      boxingAudio.playCashChime();

      if (user) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            currency: nextCurrency,
            unlockedFighters: nextUnlocked,
            selectedFighterId: fighterId,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
        }
      } else {
        persistLocal(next);
      }
      return { ok: true, message: `${fighter.name} signed and equipped!` };
    },
    [isCreatorAdmin, persistLocal, profile, user],
  );

  const recordBoutResult = useCallback(
    async (bout: BoutResultPayload): Promise<number> => {
      let purse = 0;
      if (bout.mode === 'online') {
        purse = bout.result === 'win'
          ? ONLINE_WIN_PURSE + (bout.method === 'KO' || bout.method === 'TKO' ? ONLINE_KO_BONUS : 0)
          : ONLINE_LOSS_PURSE;
      } else {
        const diff = DIFFICULTY_MAP[bout.difficulty === 'live' ? 'rookie' : bout.difficulty];
        purse = bout.result === 'win'
          ? diff.winPurse + (bout.method === 'KO' || bout.method === 'TKO' ? diff.koBonus : 0)
          : diff.lossPurse;
      }

      const isWin = bout.result === 'win';
      const isKo = isWin && (bout.method === 'KO' || bout.method === 'TKO');
      const nextCurrency = isCreatorAdmin ? 999999999 : profile.currency + purse;
      const next: PlayerProfileState = {
        ...profile,
        currency: nextCurrency,
        wins: profile.wins + (isWin ? 1 : 0),
        losses: profile.losses + (isWin ? 0 : 1),
        kos: profile.kos + (isKo ? 1 : 0),
        matchesPlayed: profile.matchesPlayed + 1,
      };
      setProfile(next);

      if (purse > 0 && isWin) {
        boxingAudio.playCashChime();
      }

      const localEntry: MatchHistoryItem = {
        id: `m_${Date.now()}`,
        mode: bout.mode,
        difficulty: bout.difficulty,
        opponentName: bout.opponentName.slice(0, 48),
        playerFighterId: bout.playerFighterId,
        result: bout.result,
        method: bout.method,
        purseEarned: purse,
        rounds: bout.rounds,
        createdAtMs: Date.now(),
      };
      setMatches((prev) => {
        const updated = [localEntry, ...prev].slice(0, 20);
        if (!user) {
          try {
            localStorage.setItem(LOCAL_MATCHES_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
        }
        return updated;
      });

      if (user) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            currency: nextCurrency,
            wins: next.wins,
            losses: next.losses,
            kos: next.kos,
            matchesPlayed: next.matchesPlayed,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
        }
        try {
          await addDoc(collection(db, 'matches'), {
            ownerId: user.uid,
            mode: bout.mode,
            difficulty: bout.difficulty,
            opponentName: bout.opponentName.slice(0, 48),
            playerFighterId: bout.playerFighterId,
            result: bout.result,
            method: bout.method,
            purseEarned: purse,
            rounds: bout.rounds,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'matches');
        }
      } else {
        persistLocal(next);
      }

      return purse;
    },
    [isCreatorAdmin, persistLocal, profile, user],
  );

  const renameDisplayName = useCallback(
    async (newName: string) => {
      const cleaned = newName.trim().slice(0, 28);
      if (!cleaned) return;
      const next = { ...profile, displayName: cleaned };
      setProfile(next);
      if (user) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            displayName: cleaned,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
        }
      } else {
        persistLocal(next);
      }
    },
    [persistLocal, profile, user],
  );

  return {
    user,
    authReady,
    authBusy,
    authError,
    isCreatorAdmin,
    profile,
    matches,
    signInWithGoogle,
    signOutUser,
    buyOrEquipFighter,
    recordBoutResult,
    renameDisplayName,
  };
}
