"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Author from "./Author";
import type { GameSummary } from "./chesscom";
import { readGameLink } from "./gameLink";
import { AddIcon, BestIcon, CloseIcon, RightIcon, TimeClassIcon } from "./icons";
import LinkedGame from "./LinkedGame";
import { Avatar, Flag, TitleBadge, useProfile } from "./Player";
import {
  fetchLatest, nameOf, playerId, samePlayer, SITE_NAME, siteOf, type GamePage, type PlayerId, type Site,
} from "./players";
import type { PlayerCard } from "./usePlayer";

const SAMPLE_PGN = `[Event "Paris Opera"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

// Times measured on a laptop, for a game of about 40 moves.
const DEPTHS = [
  { value: 12, label: "Quick", note: "A first look, in a few seconds." },
  { value: 16, label: "Standard", color: "bg-accent", note: "About 15 seconds for a long game. Right for most games." },
  { value: 20, label: "Deep", color: "bg-[#3a6cb0]", note: "Under a minute for a long game, more on phones." },
  { value: 22, label: "Max", color: "bg-deep", note: "The most thorough: 1 to 2 minutes for a long game on a laptop, several on a phone." },
];

const OUTCOMES = {
  Won: { sign: "+", color: "bg-[#5d9a3c]" },
  Lost: { sign: "−", color: "bg-[#d9483b]" },
  Drew: { sign: "=", color: "bg-[#73808e]" },
};

function Segments<T extends string | number>({
  label, options, value, onChange,
}: {
  label: string;
  /** `color` is for the option while it is chosen. */
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-surface p-1">
      {options.map((option) => (
        <button
          key={option.value}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={`min-h-[2.5rem] flex-1 rounded-lg text-sm font-bold transition ${
            value === option.value ? `${option.color ?? "bg-raised"} text-white` : "text-muted hover:text-white"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function GameRow({ game, accuracy, onOpen }: { game: GameSummary; accuracy?: number; onOpen: () => void }) {
  const row = useRef<HTMLLIElement>(null);
  const [seen, setSeen] = useState(false);
  const profile = useProfile(seen && game.hasProfile ? playerId(game.site, game.opponent) : null);

  // Only look players up once their row scrolls into view.
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      setSeen(true);
    });
    if (row.current) observer.observe(row.current);
    return () => observer.disconnect();
  }, []);

  const outcome = OUTCOMES[game.outcome];
  const color = game.color === "w" ? "White" : "Black";
  const date = new Date(game.endTime * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return (
    <li ref={row}>
      <button onClick={onOpen} className="flex w-full items-center gap-3 py-2.5 text-left transition active:opacity-70 lg:px-3 lg:hover:bg-surface">
        <span title={game.timeClass} className="flex items-center gap-2 xl:w-20">
          <TimeClassIcon timeClass={game.timeClass} />
          <span className="sr-only text-sm capitalize text-muted xl:not-sr-only">{game.timeClass}</span>
        </span>
        <Avatar src={profile?.avatar} className="h-11 w-11 rounded-lg" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <TitleBadge title={profile?.title} />
            <span className="truncate font-bold">{game.opponent}</span>
            <Flag code={profile?.country} />
          </span>
          <span className="block text-sm text-muted">
            {game.opponentRating}
            <span className="xl:hidden">
              {game.opponentRating !== null && " · "}<span className="sr-only">you played </span>
              {color} · {date}
            </span>
          </span>
        </span>
        <span className="hidden w-16 text-sm text-muted xl:block">{color}</span>
        <span className="hidden w-20 text-sm text-muted xl:block">{date}</span>
        <span className="flex justify-center lg:w-16">
          <span className={`flex h-5 w-5 items-center justify-center rounded text-sm font-black leading-none ${outcome.color}`}>
            <span aria-hidden>{outcome.sign}</span>
            <span className="sr-only">{game.outcome}</span>
          </span>
        </span>
        <span className="flex w-11 justify-center lg:w-20">
          {accuracy === undefined ? (
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent">
              <BestIcon className="h-6 w-6" />
              <span className="sr-only">Review</span>
            </span>
          ) : (
            <span className="font-bold tabular-nums">{accuracy.toFixed(1)}</span>
          )}
        </span>
      </button>
    </li>
  );
}

/** Sets these accounts apart, as the same name can be used on both sites. */
const LichessTag = () => (
  <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-xs font-bold text-slate-200">Lichess</span>
);

function ProfileCard({ player, card, action, arrow = false, onOpen }: {
  player: PlayerId;
  card: PlayerCard | null;
  /** What tapping does, for screen readers. */
  action: string;
  arrow?: boolean;
  onOpen: () => void;
}) {
  const profile = card?.profile;
  return (
    <button
      onClick={onOpen}
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl bg-surface p-3 text-left transition hover:bg-raised active:scale-[0.99]"
    >
      <Avatar src={profile?.avatar} className="h-14 w-14 rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <TitleBadge title={profile?.title} />
          <span className="truncate text-lg font-extrabold">{profile?.username ?? nameOf(player)}</span>
          <Flag code={profile?.country} />
          {siteOf(player) === "lichess" && <LichessTag />}
        </span>
        <span className="mt-1 flex h-5 flex-wrap gap-x-3.5 overflow-hidden text-sm font-bold tabular-nums">
          {card?.stats?.ratings
            .filter((r) => r.timeClass !== "daily")
            .slice(0, 3)
            .map((r) => (
              <span key={r.timeClass} className="flex items-center gap-1">
                <TimeClassIcon timeClass={r.timeClass} />
                <span className="sr-only">{r.timeClass}</span>
                {r.rating}
              </span>
            ))}
        </span>
      </span>
      <span className="sr-only">{action}</span>
      {arrow && <RightIcon className="h-5 w-5 text-muted" />}
    </button>
  );
}

/** Switches between the players used lately. */
function PlayerRow({ players, selected, onSelect, onAdd }: {
  players: PlayerCard[];
  selected: string;
  onSelect: (player: PlayerId) => void;
  onAdd: () => void;
}) {
  // By name, so that faces stay put when another one is chosen.
  const sorted = [...players].sort((a, b) => nameOf(a.username).localeCompare(nameOf(b.username)));
  return (
    <div role="group" aria-label="Profiles" className="-mx-2 mb-3 flex gap-0.5">
      {sorted.map((p) => {
        const current = samePlayer(p.username, selected);
        return (
          <button
            key={p.username}
            onClick={() => !current && onSelect(p.username)}
            aria-pressed={current}
            className="flex min-w-0 max-w-[4.5rem] flex-1 flex-col items-center gap-1.5 rounded-xl p-1 transition active:scale-95"
          >
            <span className="relative">
              <Avatar
                src={p.profile?.avatar}
                className={`block h-11 w-11 rounded-full ${current ? "ring-2 ring-accent-soft ring-offset-2 ring-offset-canvas" : "opacity-60"}`}
              />
              <span className="absolute -bottom-0.5 -right-1.5">
                <Flag code={p.profile?.country} />
              </span>
            </span>
            <span className={`w-full truncate text-center text-xs font-bold ${current ? "text-white" : "text-muted"}`}>
              {p.profile?.username ?? nameOf(p.username)}
            </span>
            {siteOf(p.username) === "lichess" && <span className="-mt-1.5 text-[0.625rem] font-bold leading-none text-muted">Lichess</span>}
          </button>
        );
      })}
      <button
        onClick={onAdd}
        className="flex min-w-0 max-w-[4.5rem] flex-1 flex-col items-center gap-1.5 rounded-xl p-1 text-xs font-bold text-muted transition hover:text-white active:scale-95"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface">
          <AddIcon className="h-5 w-5" />
        </span>
        Add
      </button>
    </div>
  );
}

type Props = {
  /** The remembered player: null while unknown, "" if there is none. */
  player: PlayerId | null;
  card: PlayerCard | null;
  /** Players used before, latest first. */
  recent: PlayerCard[];
  onPlayer: (player: PlayerId) => void;
  onForget: (player: PlayerId) => void;
  /** Leaves the current player to enter another username. */
  onAdd: () => void;
  onProfile: () => void;
  /** Opens a PGN; returns a message if it cannot be read. */
  onPick: (pgn: string, side: "w" | "b", id: string | null) => string | null;
  depth: number;
  onDepth: (depth: number) => void;
  /** The player's accuracy in games already reviewed here, by game id. */
  accuracies: Record<string, number>;
};

export default function GamePicker({ player, card, recent, onPlayer, onForget, onAdd, onProfile, onPick, depth, onDepth, accuracies }: Props) {
  const [tab, setTab] = useState<"player" | "pgn">("player");
  /** Where the username being typed is from. */
  const [site, setSite] = useState<Site>("chesscom");
  const [input, setInput] = useState("");
  const [{ games, older }, setPage] = useState<GamePage>({ games: [], older: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pgn, setPgn] = useState("");
  const [pgnError, setPgnError] = useState<string | null>(null);
  const link = readGameLink(pgn);
  const request = useRef<AbortController | null>(null);
  const loaded = useRef("");

  const run = useCallback(async (task: (signal: AbortSignal) => Promise<void>) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    try {
      await task(controller.signal);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  const loadPlayer = useCallback(
    (id: PlayerId, onFound?: (id: PlayerId) => void) =>
      run(async (signal) => {
        loaded.current = id;
        setPage({ games: [], older: null });
        const first = await fetchLatest(id, signal);
        if (signal.aborted) return;
        setPage(first);
        onFound?.(id);
      }),
    [run]
  );

  const select = (id: PlayerId) => {
    loaded.current = ""; // always fetch: the list may be stale
    setInput("");
    onPlayer(id);
  };

  const loadOlder = () =>
    run(async (signal) => {
      const next = await older!(signal);
      if (!signal.aborted) setPage({ games: [...games, ...next.games], older: next.older });
    });

  useEffect(() => {
    // Returning visitors pick up where they left off.
    if (player && loaded.current !== player) loadPlayer(player);
  }, [player, loadPlayer]);

  useEffect(() => () => request.current?.abort(), []);

  return (
    // On phones everything is one column, with the settings below the games.
    <main className="mx-auto flex max-w-lg flex-col px-4 pb-8 pt-6 lg:grid lg:max-w-6xl lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:px-8 lg:pt-10">
      <div className="no-scrollbar contents lg:sticky lg:top-0 lg:-mx-3 lg:-mt-10 lg:block lg:max-h-dvh lg:overflow-y-auto lg:px-3 lg:py-10">
        <div>
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-black">Game Review</h1>
        {/* On phones the contact details are below a long list of games. */}
        <a href="#contact" className="-m-2 p-2 text-sm font-bold text-muted hover:text-white lg:hidden">
          Contact
        </a>
      </div>
      <p className="mt-1 text-muted">Every move graded by Stockfish, right in your browser.</p>

      <div className="mt-5">
        <Segments
          label="Where the game comes from"
          options={[
            { value: "player", label: "Username" },
            { value: "pgn", label: "Link or PGN" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
          {tab === "player" && (
            <div className="mt-4">
          {player && (
            <>
              <PlayerRow players={recent} selected={player} onSelect={select} onAdd={onAdd} />
              <ProfileCard player={player} card={card} action="View profile" arrow onOpen={onProfile} />
            </>
          )}
          {player === "" && (
            <>
            <div role="radiogroup" aria-label="Site" className="mb-2 flex gap-5">
              {(Object.keys(SITE_NAME) as Site[]).map((s) => (
                <label key={s} className="flex min-h-[2.5rem] cursor-pointer items-center gap-2 font-bold">
                  <input
                    type="radio"
                    name="site"
                    checked={site === s}
                    onChange={() => {
                      setSite(s);
                      setError(null);
                    }}
                    className="h-5 w-5 accent-accent-soft"
                  />
                  {SITE_NAME[s]}
                </label>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!input.trim()) return;
                loadPlayer(playerId(site, input.trim()), (id) => {
                  setInput("");
                  onPlayer(id);
                });
              }}
            >
              <input
                value={input}
                onChange={(e) => {
                  // A game link pasted here belongs on the other tab.
                  if (!readGameLink(e.target.value)) return setInput(e.target.value);
                  setPgn(e.target.value);
                  setPgnError(null);
                  setTab("pgn");
                }}
                aria-label={`${SITE_NAME[site]} username`}
                placeholder={`${SITE_NAME[site]} username`}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                className="field"
              />
              <button type="submit" disabled={!input.trim()} className="btn-quiet shrink-0">
                Continue
              </button>
            </form>
            </>
          )}
            </div>
          )}
        </div>
      <section className="order-1 mt-8 border-t border-line pt-5">
        <h2 className="pb-2 text-sm font-bold text-muted">Analysis depth</h2>
        <Segments label="Analysis depth" options={DEPTHS} value={depth} onChange={onDepth} />
        <p className="pt-2 text-sm text-muted">{DEPTHS.find((d) => d.value === depth)?.note}</p>
      </section>
      <Author />
      <footer className="order-1 mt-8 text-xs leading-relaxed text-muted">
        Grades are this tool&apos;s own estimate and can differ from Chess.com&apos;s and Lichess&apos;s. Not affiliated with either. Engine:{" "}
        <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer" className="underline">
          Stockfish.js
        </a>{" "}
        (GPL-3.0). Pieces by Colin M.L. Burnett. Openings from Lichess. Flags from flag-icons. Sounds by
        JJTaynos, simone_ds and el_boss on Freesound.
        <span className="mt-3 block">
          To see how this site is used, we record visits: IP address, country, device, the username chosen
          and the time. IP addresses are erased after 90 days.
        </span>
      </footer>
      </div>

      {tab === "player" ? (
        <section>
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-500/15 px-4 py-3 text-red-200">{error}</p>}
          {player === "" && recent.length > 0 && (
            <>
              <h2 className="pb-2 pt-6 text-lg font-extrabold lg:pt-0 lg:text-2xl">Profiles</h2>
              <ul className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:gap-3">
                {recent.map((p) => (
                  <li key={p.username} className="flex items-center gap-1">
                    <ProfileCard
                      player={p.username}
                      card={p}
                      action="Use this profile"
                      onOpen={() => select(p.username)}
                    />
                    <button onClick={() => onForget(p.username)} aria-label={`Remove ${nameOf(p.username)}`} className="icon-btn">
                      <CloseIcon className="h-5 w-5" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {error && player && games.length === 0 && (
            <button onClick={() => loadPlayer(player)} className="btn-quiet mt-3 w-full">Try again</button>
          )}

          {player && games.length > 0 && (
            <>
              <div className="flex items-center gap-3 pb-1 pt-6 text-sm font-bold text-muted lg:px-3 lg:pt-0">
                <h2 className="flex-1 text-lg font-extrabold text-white lg:text-2xl">Game history</h2>
                <span className="hidden w-16 xl:block">Played</span>
                <span className="hidden w-20 xl:block">Date</span>
                <span className="hidden w-16 text-center lg:block">Result</span>
                <span className="lg:w-20 lg:text-center">Accuracy</span>
              </div>
              <ul className="divide-y divide-line">
                {games.map((game) => (
                  <GameRow
                    key={game.id}
                    game={game}
                    accuracy={accuracies[game.id]}
                    onOpen={() => setError(onPick(game.pgn, game.color, game.id))}
                  />
                ))}
              </ul>
            </>
          )}

          {loading ? (
            <p role="status" className="py-6 text-center text-muted">Loading games…</p>
          ) : player && older ? (
            <button onClick={loadOlder} className="btn-quiet mt-3 w-full">Load earlier games</button>
          ) : (
            player !== null && !(player ? games.length : recent.length) && !error && (
              <p className="py-10 text-center text-muted">
                {player ? `${nameOf(player)} has no standard games to review.` : "Enter your username once and this browser will remember it."}
              </p>
            )
          )}
        </section>
      ) : (
        <section className="mt-4 lg:mt-0">
          <textarea
            value={pgn}
            onChange={(e) => {
              setPgn(e.target.value);
              setPgnError(null);
            }}
            rows={link ? 2 : 9}
            aria-label="Game link or PGN"
            placeholder={"https://www.chess.com/game/live/…\n\nor\n\nhttps://lichess.org/…\n\nor\n\n1. e4 e5 2. Nf3 Nc6 …"}
            spellCheck={false}
            className={`field font-mono ${link ? "resize-none" : "resize-y lg:min-h-[28rem]"}`}
          />
          {pgnError && <p role="alert" className="mt-2 rounded-xl bg-red-500/15 px-4 py-3 text-red-200">{pgnError}</p>}
          {link ? (
            <LinkedGame
              key={`${link.site}/${link.kind}/${link.id}`}
              link={link}
              player={player}
              // The accuracy is kept for the game list, which is about the player in use.
              onFound={(game) =>
                onPick(game.pgn, game.color, player && samePlayer(playerId(game.site, game.player), player) ? game.id : null)
              }
            />
          ) : (
          <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-stretch">
            <button disabled={!pgn.trim()} onClick={() => setPgnError(onPick(pgn, "w", null))} className="btn-primary">
              Review game
            </button>
            <button
              onClick={() => {
                setPgn(SAMPLE_PGN);
                setPgnError(null);
              }}
              className="btn-quiet"
            >
              Use a famous game
            </button>
          </div>
          )}
        </section>
      )}
    </main>
  );
}
