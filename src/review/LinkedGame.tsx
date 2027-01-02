import { useEffect, useRef, useState } from "react";
import { findGame, type GameSummary } from "./chesscom";
import type { GameLink } from "./gameLink";
import { t } from "./i18n";
import { fetchGame } from "./lichess";
import { nameOf, siteOf, type PlayerId } from "./players";

type Props = {
  link: GameLink;
  /** The player in use, as a first guess at whose game it is. */
  player: PlayerId | null;
  /** Opens the game, or returns what is wrong with it. */
  onFound: (game: GameSummary) => string | null;
};

/**
 * Finds a linked game. Lichess looks one up by its id; Chess.com only lists games
 * by player, so there it takes one of the two names.
 */
export default function LinkedGame({ link, player, onFound }: Props) {
  const byId = link.site === "lichess";
  const mine = player && siteOf(player) === link.site ? nameOf(player) : null;
  const [username, setUsername] = useState(link.username ?? mine ?? "");
  const [month, setMonth] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const searching = month !== null;

  useEffect(() => () => request.current?.abort(), []);

  const stop = () => {
    request.current?.abort();
    setMonth(null);
  };

  const search = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setMonth("");
    try {
      const game = byId
        ? await fetchGame(link.id, link.side, mine, controller.signal)
        : await findGame(link, username.trim(), controller.signal, setMonth);
      if (controller.signal.aborted) return;
      setError(onFound(game));
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : t("Something went wrong."));
    }
    setMonth(null);
  };

  return (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if ((byId || username.trim()) && !searching) void search();
      }}
    >
      {!byId && (
        <>
      <label htmlFor="linked-player" className="font-bold">
        {t("Who played this game?")}
      </label>
      <p className="mt-1 text-sm text-muted">{t("Either player's Chess.com username. The game is looked up in their history.")}</p>
      <input
        id="linked-player"
        value={username}
        onChange={(e) => {
          setUsername(e.target.value);
          setError(null);
        }}
        disabled={searching}
        placeholder={t("{site} username", { site: "Chess.com" })}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className="field mt-2"
      />
        </>
      )}
      {error && <p role="alert" className="problem mt-2">{error}</p>}
      {searching ? (
        <div className="mt-3 flex items-center gap-3">
          <p role="status" className="flex-1 text-muted">{byId ? t("Opening the game…") : month ? t("Looking through {month}…", { month }) : t("Looking through their games…")}</p>
          <button type="button" onClick={stop} className="btn-quiet">{t("Cancel")}</button>
        </div>
      ) : (
        <button type="submit" disabled={!byId && !username.trim()} className="btn-primary mt-3 w-full">
          {t(byId ? "Review game" : "Find game")}
        </button>
      )}
    </form>
  );
}
