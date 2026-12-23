/** What `play` can switch to by its name. */
export interface Branch {
    name: string;
    /** When its last commit was made, in milliseconds since 1970. Missing if nobody said. */
    committedAt?: number;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** When the last commit of a branch was made, such as `23 Dec 22:41, 5 min ago`, in the time zone of whoever runs this. */
export function describeAge({ committedAt }: Branch, now = Date.now()): string {
    if (committedAt === undefined) return 'branch';
    const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
    const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
    const age = now - committedAt;
    const count = (unit: number) => Math.floor(age / unit);
    const ago =
        age < MINUTE
            ? 'just now'
            : age < HOUR
              ? `${count(MINUTE)} min ago`
              : age < DAY
                ? `${count(HOUR)} h ago`
                : `${count(DAY)} d ago`;
    return `${day.format(committedAt)} ${time.format(committedAt)}, ${ago}`;
}
