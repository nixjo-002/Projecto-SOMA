import type { Queryable } from './group-cash';

// Las lecturas paralelas sobre un pool deben serializarse cuando comparten
// una sola conexión para ver la misma instantánea dentro de la transacción.
export function serialQueries(db: Queryable): Queryable {
  let queue = Promise.resolve();
  return {
    query(sql, params) {
      const result = queue.then(() => db.query(sql, params));
      queue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
}
