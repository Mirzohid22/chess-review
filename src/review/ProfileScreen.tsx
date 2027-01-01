import type { ReactNode } from "react";
import type { RatingStats, Record as GameRecord } from "./chesscom";
import { BackIcon, BestIcon, TimeClassIcon } from "./icons";
import { Avatar, Flag, TitleBadge } from "./Player";
import ScreenHeader from "./ScreenHeader";
import type { PlayerCard } from "./usePlayer";

const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function RecordBar({ record }: { record: GameRecord }) {
  const parts = [
    { label: "won", count: record.win, color: "bg-[#5d9a3c]" },
    { label: "drawn", count: record.draw, color: "bg-[#73808e]" },
    { label: "lost", count: record.loss, color: "bg-[#d9483b]" },
  ];
  return (
    <>
      <div aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {parts.map((p) => p.count > 0 && <span key={p.label} className={p.color} style={{ flexGrow: p.count }} />)}
      </div>
      <p className="mt-1.5 flex justify-between text-sm text-muted">
        {parts.map((p) => (
          <span key={p.label}>
            <span className="font-bold text-white">{number.format(p.count)}</span> {p.label}
          </span>
        ))}
      </p>
    </>
  );
}

function RatingRow({ icon, label, rating, best, record }: {
  icon: ReactNode;
  label: string;
  rating: number;
  best?: number | null;
  record?: GameRecord;
}) {
  return (
    <li className="rounded-xl bg-surface p-4">
      <div className="flex items-center gap-3">
        {icon}
        <span className="font-bold">{label}</span>
        <span className="ml-auto text-right leading-tight">
          <span className="text-xl font-black tabular-nums">{rating}</span>
          {best != null && <span className="block text-sm text-muted">Best {best}</span>}
        </span>
      </div>
      {record && record.win + record.draw + record.loss > 0 && <RecordBar record={record} />}
    </li>
  );
}

function total(ratings: RatingStats[]): GameRecord {
  return ratings.reduce(
    (sum, { record }) => ({
      win: sum.win + record.win,
      draw: sum.draw + record.draw,
      loss: sum.loss + record.loss,
    }),
    { win: 0, draw: 0, loss: 0 }
  );
}

type Props = { player: string; card: PlayerCard | null; onBack: () => void; onSwitch: () => void };

export default function ProfileScreen({ player, card, onBack, onSwitch }: Props) {
  const profile = card?.profile;
  const stats = card?.stats;
  const all = total(stats?.ratings ?? []);
  const games = all.win + all.draw + all.loss;
  const facts = [
    { label: "Games", value: games > 0 ? compact.format(games) : null },
    { label: "Win rate", value: games > 0 ? `${Math.round((100 * all.win) / games)}%` : null },
    { label: "Followers", value: profile?.followers != null ? compact.format(profile.followers) : null },
    { label: "League", value: profile?.league ?? null },
  ].filter((fact) => fact.value !== null);

  return (
    <main className="mx-auto max-w-lg lg:max-w-6xl">
      <ScreenHeader
        title="Profile"
        back={
          <button onClick={onBack} aria-label="Back" className="icon-btn">
            <BackIcon />
          </button>
        }
      />
      {/* On phones the two columns fold into one, with the links last. */}
      <div className="flex flex-col px-4 pb-8 pt-3 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:px-8 lg:pt-6">
        <div className="contents lg:block">
        <div className="flex items-center gap-4">
          <Avatar src={profile?.avatar} className="h-24 w-24 rounded-2xl" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <TitleBadge title={profile?.title} />
              <h2 className="truncate text-2xl font-black">{profile?.username ?? player}</h2>
              <Flag code={profile?.country} />
            </div>
            {profile?.name && <p className="truncate text-muted">{profile.name}</p>}
            {profile?.joined != null && (
              <p className="text-sm text-muted">
                Joined{" "}
                {new Date(profile.joined * 1000).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
              </p>
            )}
          </div>
        </div>

        {facts.length > 0 && (
          <dl className="mt-5 flex rounded-xl bg-surface py-3">
            {facts.map((fact) => (
              <div key={fact.label} className="flex min-w-0 flex-1 flex-col-reverse px-1 text-center">
                <dt className="text-xs text-muted">{fact.label}</dt>
                <dd className="truncate text-lg font-black">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="order-last mt-6 flex flex-col gap-2">
          <a
            href={`https://www.chess.com/member/${encodeURIComponent(player)}`}
            target="_blank"
            rel="noreferrer"
            className="btn-quiet text-center"
          >
            Open on Chess.com
          </a>
          <button onClick={onSwitch} className="btn-quiet">Switch profile</button>
        </div>
        </div>

        <div>
        <h3 className="pb-2 pt-6 text-lg font-extrabold lg:pt-0">Ratings</h3>
        {!stats ? (
          <p role="status" className="py-6 text-center text-muted">
            Ratings will show here once Chess.com answers.
          </p>
        ) : stats.ratings.length === 0 && stats.puzzles === null ? (
          <p className="py-6 text-center text-muted">No rated games yet.</p>
        ) : (
          <ul className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:gap-3">
            {stats.ratings.map((r) => (
              <RatingRow
                key={r.timeClass}
                icon={<TimeClassIcon timeClass={r.timeClass} />}
                label={r.timeClass[0].toUpperCase() + r.timeClass.slice(1)}
                rating={r.rating}
                best={r.best}
                record={r.record}
              />
            ))}
            {stats.puzzles !== null && (
              <RatingRow
                icon={<BestIcon className="h-5 w-5 text-sky-300" />}
                label="Puzzles, highest"
                rating={stats.puzzles}
              />
            )}
          </ul>
        )}
        </div>
      </div>
    </main>
  );
}
