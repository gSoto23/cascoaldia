import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import {
  expiration,
  expiresSoon,
  idNumberText,
  isMissing,
  isReady,
  nextExpiration,
  overall,
  PERSON_STATES,
  type Permits,
  type Person,
  type PersonState,
  personStates,
  plain,
  type Roster,
  type RosterQuery,
  stoppingCourses,
} from '@radarepp/schema';
import type { Manager } from '../access/access.service.js';
import { ContractorsService } from '../contractors/contractors.service.js';
import { PeopleService, withoutPrivate } from './people.service.js';

/** Who receives equipment: first who lacks something, and then who is about to. */
const turn = (person: Person, today: string) => {
  if (overall(person, today) === 'missing') return 0;
  return person.equipment.some((item) => expiration(item.expiresOn, today) === 'soon') ? 1 : 2;
};

/** What the warehouse may ask for. The rest would tell who has not taken a course. */
const ofWarehouse: readonly PersonState[] = ['missing', 'unknown', 'contractor'];

/** The people as the screens list them. It looks at everyone, and answers with one page. */
@Injectable()
export class RosterService {
  constructor(
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(ContractorsService) private readonly contractors: ContractorsService,
  ) {}

  async find({ companyId, role }: Manager, query: RosterQuery): Promise<Roster> {
    const safety = role === 'safety';
    const mayAsk = (state: PersonState) => safety || ofWarehouse.includes(state);
    if (!safety && query.view === 'pending') throw new ForbiddenException();
    if (query.state && !mayAsk(query.state)) throw new ForbiddenException();
    const [{ today, people }, { permits }] = await Promise.all([
      this.people.list(companyId),
      this.contractors.permits(companyId),
    ]);
    const byPerson = Map.groupBy(permits, (permit) => permit.personId);
    const permitsOf = (person: Person) => byPerson.get(person.id) ?? [];
    const ready = new Set(people.filter((person) => isReady(person, permitsOf(person), today)));

    const inView = this.view(query.view, people, ready, today);
    const wanted = plain(query.search);
    const { state, position, lacking } = query;
    const found = inView.filter(
      (person) =>
        (!state || personStates[state](person, today)) &&
        (!position || person.position.id === position) &&
        (!lacking ||
          person.equipment.some((item) => item.id === lacking && isMissing(item, today))) &&
        (!wanted || textOf(person, permitsOf(person)).includes(wanted)),
    );
    const page = Math.min(query.page, Math.max(1, Math.ceil(found.length / query.size)));
    const shown = found.slice((page - 1) * query.size, page * query.size);
    return {
      today,
      total: people.length,
      ready: safety ? ready.size : 0,
      counts: Object.fromEntries(
        PERSON_STATES.map((key) => [
          key,
          mayAsk(key) ? people.filter((person) => personStates[key](person, today)).length : 0,
        ]),
      ) as Roster['counts'],
      courseStops: safety && people.some((person) => stoppingCourses(person, today).length > 0),
      inView: inView.length,
      found: found.length,
      page,
      people: safety ? shown : shown.map(withoutPrivate),
      permits: safety ? shown.flatMap(permitsOf) : [],
    };
  }

  /** They arrive sorted by name, and sorting again keeps that among equals. */
  private view(view: RosterQuery['view'], people: Person[], ready: Set<Person>, today: string) {
    if (view === 'all') return people;
    if (view === 'deliver') {
      // Contractors bring their own.
      return people
        .filter((person) => person.kind === 'plant')
        .map((person) => ({ person, turn: turn(person, today) }))
        .sort((a, b) => a.turn - b.turn)
        .map(({ person }) => person);
    }
    // Who cannot enter comes first, and then what expires sooner.
    return people
      .filter(
        (person) =>
          !ready.has(person) || expiresSoon(person, today) || personStates.course(person, today),
      )
      .map((person) => ({
        person,
        urgency: ready.has(person) ? nextExpiration(person, today) : '',
      }))
      .sort((a, b) => a.urgency.localeCompare(b.urgency))
      .map(({ person }) => person);
  }
}

const textOf = (person: Person, permits: Permits['permits']) =>
  plain(
    [
      person.name,
      person.position.name,
      idNumberText(person.idNumber),
      ...permits.map((permit) => permit.contractor.name),
    ].join(' '),
  );
