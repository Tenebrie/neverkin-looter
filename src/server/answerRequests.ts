import type { Connection } from '../net/connection.ts';

/** Answers what a page that is a tool asks, each request with its own `id`. `parse` returns undefined for what is malformed. */
export const answerRequests =
    <Request extends { id: number }>(
        parse: (data: unknown) => Request | undefined,
        answer: (request: Request) => object,
    ) =>
    (connection: Connection): void =>
        connection.onMessage((data) => {
            const request = parse(data);
            // Nothing of ours sends anything else.
            if (!request) return connection.close();
            connection.send(JSON.stringify({ id: request.id, ...answer(request) }));
        });
