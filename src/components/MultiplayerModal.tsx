import React, { useEffect, useState } from 'react';
import { DIFFICULTY_CATALOG, LEVEL_CATALOG, getDifficultyDef, getLevelById } from '../game/rules';
import type {
  ConnectionStatus,
  Difficulty,
  FriendsSnapshot,
  LevelId,
  OpenRoomSummary,
  RoomLobbyState,
} from '../game/types';
import { progressService, type AuthUser } from '../services/progressService';

interface MultiplayerModalProps {
  isOnline: boolean;
  connectionStatus: ConnectionStatus;
  lobby: RoomLobbyState | null;
  localPilotId: string | null;
  currentUser: AuthUser | null;
  defaultCallsign: string;
  initialRoomCode: string;
  difficulty: Difficulty;
  levelId: LevelId;
  error: string | null;
  inviteFeedback: string | null;
  onClearError: () => void;
  onFetchRooms: () => Promise<OpenRoomSummary[]>;
  onCreateRoom: (callsign: string, difficulty: Difficulty, levelId: LevelId, isPrivate: boolean) => void;
  onJoinRoom: (code: string, callsign: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready?: boolean) => void;
  onUpdateSettings: (difficulty: Difficulty, levelId: LevelId, isPrivate?: boolean) => void;
  onSendRoomChat: (text: string) => void;
  onInviteFriend: (username: string) => void;
  onOpenAccount: () => void;
  onStartMatch: () => void;
  onClose: () => void;
}

type LobbyBrowserTab = 'friends' | 'open';

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  isOnline,
  connectionStatus,
  lobby,
  localPilotId,
  currentUser,
  defaultCallsign,
  initialRoomCode,
  difficulty,
  levelId,
  error,
  inviteFeedback,
  onClearError,
  onFetchRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onUpdateSettings,
  onSendRoomChat,
  onInviteFriend,
  onOpenAccount,
  onStartMatch,
  onClose,
}) => {
  const [callsign, setCallsign] = useState(defaultCallsign || 'Solar Pilot');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [createPrivate, setCreatePrivate] = useState(true);
  const [browserTab, setBrowserTab] = useState<LobbyBrowserTab>('friends');
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [friendsData, setFriendsData] = useState<FriendsSnapshot>({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
  });
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [friendUsernameInput, setFriendUsernameInput] = useState('');
  const [friendActionMsg, setFriendActionMsg] = useState<string | null>(null);
  const [friendActionErr, setFriendActionErr] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [recentWingmates] = useState<string[]>(() => progressService.getRecentWingmates());

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode]);

  useEffect(() => {
    if (!lobby && isOnline) {
      let active = true;
      setLoadingRooms(true);
      void onFetchRooms().then((rooms) => {
        if (active) {
          setOpenRooms(rooms);
          setLoadingRooms(false);
        }
      });
      return () => {
        active = false;
      };
    }
  }, [lobby, isOnline, onFetchRooms]);

  const loadFriends = async () => {
    if (!currentUser || !isOnline) return;
    setLoadingFriends(true);
    const res = await progressService.fetchFriends();
    setLoadingFriends(false);
    if (res.ok) {
      setFriendsData(res.data);
    }
  };

  useEffect(() => {
    if (currentUser && isOnline) {
      void loadFriends();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, isOnline, lobby?.code]);

  const refreshRooms = () => {
    if (!isOnline) return;
    setLoadingRooms(true);
    void onFetchRooms().then((rooms) => {
      setOpenRooms(rooms);
      setLoadingRooms(false);
    });
  };

  const handleCopyInvite = async () => {
    if (!lobby) return;
    const url = `${window.location.origin}/?room=${lobby.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleShareInvite = async () => {
    if (!lobby) return;
    const url = `${window.location.origin}/?room=${lobby.code}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Solar Wing Co-Op Squadron',
          text: `Join my Solar Wing squadron! Room Code: ${lobby.code}`,
          url,
        });
        return;
      } catch {
        // Fall through to clipboard copy
      }
    }
    await handleCopyInvite();
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendUsernameInput.trim()) return;
    setFriendActionErr(null);
    setFriendActionMsg(null);
    const res = await progressService.sendFriendRequest(friendUsernameInput);
    if (res.ok) {
      setFriendsData(res.data);
      setFriendActionMsg(`Friend request sent to ${friendUsernameInput.trim()}.`);
      setFriendUsernameInput('');
    } else {
      setFriendActionErr(res.error);
    }
  };

  const handleAcceptFriend = async (username: string) => {
    setFriendActionErr(null);
    const res = await progressService.acceptFriendRequest(username);
    if (res.ok) {
      setFriendsData(res.data);
      setFriendActionMsg(`${username} added to your Friends list!`);
    } else {
      setFriendActionErr(res.error);
    }
  };

  const handleRemoveFriend = async (username: string) => {
    setFriendActionErr(null);
    const res = await progressService.removeFriend(username);
    if (res.ok) {
      setFriendsData(res.data);
    } else {
      setFriendActionErr(res.error);
    }
  };

  const cleanCallsign = callsign.trim().length >= 2 ? callsign.trim() : 'Solar Pilot';
  const localPilot = lobby?.players.find((p) => p.id === localPilotId) || null;
  const isHost = Boolean(lobby && localPilotId && lobby.hostId === localPilotId);
  const connectedCount = lobby ? lobby.players.filter((p) => p.connected).length : 0;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b14]/82 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Friends & Squadron Co-Op"
        data-testid="multiplayer-modal"
        className="w-full max-w-2xl rounded-lg bg-[#111a2c] border border-slate-700/80 p-5 sm:p-6 shadow-2xl my-auto"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide uppercase text-white">
              Friends &amp; Squadron Co-Op
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Create private friend rooms or open lobbies for up to 4 pilots, invite friends in 1 click, and revive downed wings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!lobby) onClose();
              else onLeaveRoom();
            }}
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
          >
            {lobby ? 'Leave Room' : 'Close'}
          </button>
        </div>

        {!isOnline && (
          <div className="mt-4 rounded bg-rose-950/50 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
            No internet connection detected. Online multiplayer requires network access, while Solo Flight remains playable offline.
          </div>
        )}

        {(error || inviteFeedback) && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded bg-slate-900 border border-sky-500/40 px-3.5 py-2.5 text-xs text-sky-200">
            <span>{error || inviteFeedback}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-sky-300 hover:text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {!lobby ? (
          <div className="mt-4 flex flex-col gap-4">
            <div>
              <label
                htmlFor="coop-callsign"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
              >
                Pilot Callsign
              </label>
              <input
                id="coop-callsign"
                type="text"
                maxLength={20}
                value={callsign}
                onChange={(e) => {
                  onClearError();
                  setCallsign(e.target.value);
                }}
                placeholder="Enter pilot callsign"
                className="w-full px-3.5 py-2 rounded-md bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Create Squadron */}
              <div className="rounded-md bg-slate-900/90 border border-slate-800 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">Create Squadron</span>
                    <button
                      type="button"
                      data-testid="private-room-toggle"
                      onClick={() => setCreatePrivate((p) => !p)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border cursor-pointer ${
                        createPrivate
                          ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                          : 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                      }`}
                    >
                      {createPrivate ? 'Friends / Private' : 'Open Lobby'}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">
                    {createPrivate
                      ? `Private 4-pilot room in ${getLevelById(levelId).name} (${getDifficultyDef(difficulty).label}) — joinable only by code, invite link, or Friends.`
                      : `Public 4-pilot lobby in ${getLevelById(levelId).name} (${getDifficultyDef(difficulty).label}) — listed in Open Squadrons.`}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="create-room-btn"
                  disabled={!isOnline || connectionStatus === 'connecting'}
                  onClick={() => onCreateRoom(cleanCallsign, difficulty, levelId, createPrivate)}
                  className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  {connectionStatus === 'connecting' ? 'Connecting...' : 'Create Room'}
                </button>
              </div>

              {/* Join By Room Code */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!isOnline || joinCode.trim().length < 4) return;
                  onJoinRoom(joinCode.trim().toUpperCase(), cleanCallsign);
                }}
                className="rounded-md bg-slate-900/90 border border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-white">Join Friend by Code</div>
                  <input
                    id="coop-room-code"
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => {
                      onClearError();
                      setJoinCode(e.target.value.toUpperCase());
                    }}
                    placeholder="ROOM CODE (E.G. 7KX4M)"
                    className="mt-2 w-full px-3 py-2 rounded bg-slate-950 border border-slate-700 font-mono-tabular text-sm font-bold tracking-widest text-sky-300 placeholder:text-slate-600 focus:outline-none focus:border-sky-400 uppercase"
                  />
                </div>
                <button
                  type="submit"
                  data-testid="join-room-btn"
                  disabled={!isOnline || joinCode.trim().length < 4}
                  className="w-full py-2.5 px-4 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Join Squadron
                </button>
              </form>
            </div>

            {/* Friends & Open Squadrons Switcher */}
            <div
              data-testid="friends-and-rooms-panel"
              className="rounded-md bg-slate-900/75 border border-slate-800 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="coop-tab-friends"
                    onClick={() => setBrowserTab('friends')}
                    className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                      browserTab === 'friends'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    Friends ({friendsData.friends.length})
                  </button>
                  <button
                    type="button"
                    data-testid="coop-tab-open"
                    onClick={() => setBrowserTab('open')}
                    className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                      browserTab === 'open'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    Open Squadrons ({openRooms.length})
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!isOnline || (browserTab === 'open' ? loadingRooms : loadingFriends)}
                  onClick={() => (browserTab === 'open' ? refreshRooms() : void loadFriends())}
                  className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer disabled:opacity-50"
                >
                  Refresh
                </button>
              </div>

              {browserTab === 'friends' ? (
                <div className="space-y-3">
                  {!currentUser ? (
                    <div className="rounded bg-slate-950/75 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-300">
                        Sign in to add friends by Pilot Username, see when they&apos;re online, and send 1-click Squadron Invites. (You can still host or join via Room Code anytime!)
                      </div>
                      <button
                        type="button"
                        onClick={onOpenAccount}
                        className="px-3.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-xs font-bold text-slate-950 cursor-pointer shrink-0"
                      >
                        Sign In / Create Account
                      </button>
                    </div>
                  ) : (
                    <>
                      <form onSubmit={(e) => void handleAddFriend(e)} className="flex items-center gap-2">
                        <input
                          type="text"
                          data-testid="add-friend-input"
                          value={friendUsernameInput}
                          onChange={(e) => {
                            setFriendActionErr(null);
                            setFriendActionMsg(null);
                            setFriendUsernameInput(e.target.value);
                          }}
                          placeholder="Add friend by exact Pilot Username..."
                          maxLength={24}
                          className="flex-1 rounded bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                        />
                        <button
                          type="submit"
                          data-testid="add-friend-btn"
                          disabled={!isOnline || !friendUsernameInput.trim()}
                          className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-xs font-bold text-slate-950 cursor-pointer whitespace-nowrap"
                        >
                          Add Friend
                        </button>
                      </form>

                      {(friendActionErr || friendActionMsg) && (
                        <div
                          className={`text-xs px-3 py-1.5 rounded border ${
                            friendActionErr
                              ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                              : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                          }`}
                        >
                          {friendActionErr || friendActionMsg}
                        </div>
                      )}

                      {friendsData.incomingRequests.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                            Incoming Friend Requests
                          </div>
                          {friendsData.incomingRequests.map((reqName) => (
                            <div
                              key={reqName}
                              className="flex items-center justify-between gap-2 rounded bg-slate-950/80 border border-amber-500/35 px-3 py-2"
                            >
                              <span className="text-xs font-bold text-white">{reqName}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleAcceptFriend(reqName)}
                                  className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-[11px] font-bold text-slate-950 cursor-pointer"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveFriend(reqName)}
                                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {friendsData.friends.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          No friends added yet. Enter a friend&apos;s Pilot Username above to squad up anytime!
                        </p>
                      ) : (
                        <ul className="divide-y divide-slate-800/80 max-h-44 overflow-y-auto">
                          {friendsData.friends.map((fr) => (
                            <li key={fr.username} className="py-2 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    fr.online ? 'bg-emerald-400' : 'bg-slate-600'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white truncate">
                                    {fr.username}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {fr.inRoomCode
                                      ? `In Squadron ${fr.inRoomCode}`
                                      : fr.online
                                        ? 'Online in Hangar'
                                        : 'Offline'}{' '}
                                    · Best {fr.bestScore.toLocaleString()}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {fr.inRoomCode && (
                                  <button
                                    type="button"
                                    onClick={() => onJoinRoom(fr.inRoomCode!, cleanCallsign)}
                                    className="px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-[11px] font-bold text-slate-950 cursor-pointer"
                                  >
                                    Join Friend
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveFriend(fr.username)}
                                  className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-900/60 text-[10px] font-semibold text-slate-400 hover:text-rose-200 cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}

                  {recentWingmates.length > 0 && (
                    <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mr-1">
                        Recent Wingmates:
                      </span>
                      {recentWingmates.slice(0, 6).map((name) => (
                        <span
                          key={name}
                          className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-300"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : openRooms.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No open public lobbies right now. Switch Create Squadron to &ldquo;Open Lobby&rdquo; or join a friend by Room Code.
                </p>
              ) : (
                <ul className="divide-y divide-slate-800/80 max-h-44 overflow-y-auto">
                  {openRooms.map((room) => (
                    <li key={room.code} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {room.hostName}&apos;s Wing{' '}
                          <span className="ml-1.5 font-mono-tabular text-sky-400">{room.code}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {getLevelById(room.levelId).name} · {getDifficultyDef(room.difficulty).label} ·{' '}
                          <span className="font-mono-tabular">
                            {room.playerCount}/{room.maxPlayers}
                          </span>{' '}
                          Pilots
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => onJoinRoom(room.code, cleanCallsign)}
                        className="px-3 py-1.5 rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold text-slate-200 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Join
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {/* Room Header & Invite Link */}
            <div className="rounded-md bg-slate-900/90 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Squadron Room Code
                  </span>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      isHost && onUpdateSettings(lobby.difficulty, lobby.levelId, !lobby.isPrivate)
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                      lobby.isPrivate
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                        : 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {lobby.isPrivate ? 'Private (Friends Only)' : 'Open Lobby'}
                  </button>
                </div>
                <div
                  data-testid="room-code-display"
                  className="font-mono-tabular text-3xl font-extrabold tracking-widest text-amber-400 leading-none mt-1"
                >
                  {lobby.code}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="px-3 py-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  {copiedCode ? 'Copied Link' : 'Copy Invite Link'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  className="px-3 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-xs font-bold text-slate-950 cursor-pointer whitespace-nowrap"
                >
                  Share Invite
                </button>
              </div>
            </div>

            {/* Host / Mission Configuration */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Sector Level
                </div>
                <div className="flex flex-wrap gap-1 p-1 rounded bg-slate-900 border border-slate-800">
                  {LEVEL_CATALOG.map((lvl) => {
                    const active = lobby.levelId === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings(lobby.difficulty, lvl.id)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                          active ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-white'
                        } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
                      >
                        0{lvl.id} {lvl.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Difficulty
                </div>
                <div className="flex flex-wrap gap-1 p-1 rounded bg-slate-900 border border-slate-800">
                  {DIFFICULTY_CATALOG.map((d) => {
                    const active = lobby.difficulty === d.id;
                    const activeClass =
                      d.id === 'dynamic' ? 'bg-emerald-500 text-slate-950' : 'bg-amber-500 text-slate-950';
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings(d.id, lobby.levelId)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                          active ? activeClass : 'text-slate-300 hover:text-white'
                        } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Pilot Slots */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                <span>Squadron Roster</span>
                <span className="font-mono-tabular text-slate-300">
                  {connectedCount}/{lobby.maxPlayers} Connected
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[0, 1, 2, 3].map((slot) => {
                  const player = lobby.players.find((p) => p.slot === slot);
                  if (!player) {
                    return (
                      <div
                        key={slot}
                        className="rounded-md bg-slate-900/40 border border-dashed border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs text-slate-500"
                      >
                        <span>Open Wing Slot 0{slot + 1}</span>
                        <span>Waiting</span>
                      </div>
                    );
                  }
                  const isMe = player.id === localPilotId;
                  return (
                    <div
                      key={player.id}
                      className="rounded-md bg-slate-900 border border-slate-700/80 px-3.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: player.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {player.name}
                            {isMe ? ' (You)' : ''}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {player.isHost ? 'Flight Lead' : 'Wingmate'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider shrink-0 ${
                          !player.connected
                            ? 'text-slate-500'
                            : player.ready || player.isHost
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {!player.connected ? 'Offline' : player.ready || player.isHost ? 'Ready' : 'Standby'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Invite Friends Strip (when signed in) */}
            {currentUser && friendsData.friends.length > 0 && (
              <div className="rounded-md bg-slate-900/75 border border-slate-800 px-3.5 py-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Invite Friends to Squadron
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadFriends()}
                    className="text-[10px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    Refresh Online Status
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {friendsData.friends.map((fr) => (
                    <button
                      key={fr.username}
                      type="button"
                      onClick={() => onInviteFriend(fr.username)}
                      className="px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          fr.online ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                      />
                      <span>{fr.username}</span>
                      <span className="text-emerald-400 font-bold">Invite</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Squadron Lobby Chat */}
            <div
              data-testid="room-chat-panel"
              className="rounded-md bg-slate-950/80 border border-slate-800 p-3 space-y-2"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Squadron Comms
              </div>
              <div className="max-h-24 overflow-y-auto space-y-1 text-xs">
                {(lobby.chatMessages || []).length === 0 ? (
                  <p className="text-slate-500 text-[11px]">
                    Say hello or coordinate sectors &amp; ready checks with your wingmates...
                  </p>
                ) : (
                  (lobby.chatMessages || []).map((msg) => (
                    <div key={msg.id} className="text-slate-200">
                      <span className="font-bold text-amber-300">{msg.sender}: </span>
                      <span>{msg.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  onSendRoomChat(chatInput);
                  setChatInput('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  data-testid="room-chat-input"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={140}
                  placeholder="Message squadron..."
                  className="flex-1 rounded bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  data-testid="room-chat-send-btn"
                  disabled={!chatInput.trim()}
                  className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  Send
                </button>
              </form>
            </div>

            {/* Lobby Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
              {!isHost && localPilot && (
                <button
                  type="button"
                  onClick={() => onToggleReady(!localPilot.ready)}
                  className={`px-5 py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                    localPilot.ready
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                  }`}
                >
                  {localPilot.ready ? 'Cancel Ready' : 'Mark Ready'}
                </button>
              )}

              {isHost ? (
                <button
                  type="button"
                  data-testid="launch-squadron-btn"
                  onClick={onStartMatch}
                  className="ml-auto px-6 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-extrabold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap"
                >
                  Launch Squadron ({connectedCount})
                </button>
              ) : (
                <span className="ml-auto text-xs text-slate-400">
                  Waiting for Flight Lead to launch...
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
