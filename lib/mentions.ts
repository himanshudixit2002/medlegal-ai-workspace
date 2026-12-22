import type { Person } from "./types";

/** People whose full name follows an @. Longer names win, so "@Ann Lee" doesn't also match "Ann". */
export function findMentions(body: string, people: Person[]): Person[] {
  let rest = body.toLowerCase();
  return people
    .filter((person) => person.full_name.trim())
    .sort((a, b) => b.full_name.length - a.full_name.length)
    .filter((person) => {
      const mention = `@${person.full_name.toLowerCase()}`;
      if (!rest.includes(mention)) return false;
      rest = rest.replaceAll(mention, " ");
      return true;
    })
    .slice(0, 10);
}
