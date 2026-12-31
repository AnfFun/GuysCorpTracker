import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import type { Power } from '../data/power';
import { kyivAt } from '../lib/dates';
import { M, V, baseData, max } from '../test/fixtures';
import { optionsOf, pickOption } from '../test/ui';
import { BookingDialog } from './BookingDialog';
import { ComputerPage } from './ComputerPage';

const saveBooking = vi.fn(), addBookings = vi.fn(), deleteBookings = vi.fn(), deleteRow = vi.fn(), restoreRow = vi.fn(), reload = vi.fn(), show = vi.fn();
let data: AllData;
let power: Power | null, failed: boolean;
vi.mock('../data/PowerProvider', () => ({ usePower: () => ({ power, failed }) }));
vi.mock('../data/api', () => ({
  saveBooking: (...a: unknown[]) => saveBooking(...a),
  addBookings: (...a: unknown[]) => addBookings(...a),
  deleteBookings: (...a: unknown[]) => deleteBookings(...a),
  deleteRow: (...a: unknown[]) => deleteRow(...a),
  restoreRow: (...a: unknown[]) => restoreRow(...a),
}));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: max }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));

const h = (x: number) => x * 60;
const bk = (id: string, profile_id: string, date: string, from: number, len: number) =>
  ({ id, profile_id, starts_at: kyivAt(date, from), ends_at: kyivAt(date, from + len) });

beforeEach(() => {
  // Monday 28 December 2026, 12:10 in Kyiv.
  vi.useFakeTimers({ now: new Date('2026-12-28T10:10:00Z'), toFake: ['Date'] });
  saveBooking.mockReset().mockResolvedValue({ id: 'mine' });
  addBookings.mockReset().mockImplementation(async (rows: object[]) => rows.map((r, i) => ({ id: `new${i}`, ...r })));
  deleteBookings.mockReset().mockResolvedValue(undefined);
  deleteRow.mockReset().mockResolvedValue({ id: 'mine' });
  restoreRow.mockReset().mockResolvedValue(undefined);
  reload.mockReset().mockResolvedValue(undefined);
  show.mockReset();
  power = null;
  failed = false;
  data = { ...baseData(), bookings: [bk('his', V, '2026-12-28', h(18), h(4)), bk('mine', M, '2026-12-29', h(20), h(6))] };
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(() => vi.useRealTimers());

const page = () => render(<MemoryRouter><ComputerPage /></MemoryRouter>);
const day = (name: string) => screen.getByRole('listitem', { name });
/** The days chosen in the form. */
const chosen = () => within(screen.getByRole('group', { name: /^Days/ })).getAllByRole('button', { pressed: true }).map((x) => x.getAttribute('aria-label'));

test('says whether the computer is free now and who comes next', () => {
  page();
  expect(screen.getByTestId('pc-now')).toHaveTextContent('Free now');
  expect(screen.getByTestId('pc-now')).toHaveTextContent('until 18:00, then Vlad');
});

test('says who is using it and until when', () => {
  data.bookings = [bk('his', V, '2026-12-28', h(12), h(2))];
  page();
  expect(screen.getByTestId('pc-now')).toHaveTextContent('Vlad is on it');
  expect(screen.getByTestId('pc-now')).toHaveTextContent('until 14:00, then free');
});

test('each booking is on its day; a booking past midnight is on both', () => {
  page();
  expect(within(day('Mon 28 Dec')).getByText(/18:00–22:00/)).toHaveTextContent('Vlad');
  expect(within(day('Tue 29 Dec')).getByText(/20:00–02:00/)).toHaveTextContent('You');
  expect(within(day('Wed 30 Dec')).getByText(/until 02:00/)).toHaveTextContent('You');
  expect(within(day('Thu 31 Dec')).getByText('Free all day')).toBeInTheDocument();
});

test('every day has its own hours, three apart', () => {
  page();
  const days = screen.getAllByRole('listitem', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) / });
  expect(days).toHaveLength(7);
  for (const d of days) expect([...d.querySelectorAll('.pcaxis span')].map((x) => x.textContent)).toEqual(['0', '3', '6', '9', '12', '15', '18', '21', '24']);
  expect(document.querySelectorAll('.pcaxis')).toHaveLength(7);
});

test('only your own bookings can be opened', () => {
  page();
  expect(within(day('Mon 28 Dec')).queryByRole('button', { name: /18:00–22:00/ })).not.toBeInTheDocument();
  expect(within(day('Tue 29 Dec')).getByRole('button', { name: /20:00–02:00/ })).toBeInTheDocument();
});

test('next week shows the following Monday to Sunday', async () => {
  page();
  expect(screen.queryByRole('listitem', { name: 'Mon 4 Jan' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  expect(day('Mon 4 Jan')).toBeInTheDocument();
  expect(day('Sun 10 Jan')).toBeInTheDocument();
  expect(screen.queryByRole('listitem', { name: 'Mon 28 Dec' })).not.toBeInTheDocument();
});

test('clicking a day at 10:00 opens the form with that day and hour', async () => {
  page();
  const track = screen.getByRole('button', { name: 'Book Thu 31 Dec' });
  track.getBoundingClientRect = () => ({ left: 0, width: 240, top: 0, height: 40, right: 240, bottom: 40, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.click(track, { clientX: 104, detail: 1 });
  expect(chosen()).toEqual(['Thu 31 Dec']);
  expect(screen.getByRole('button', { name: 'From 10:00' })).toBeInTheDocument();
  // As long as Max's last booking.
  expect(screen.getByRole('button', { name: 'To 16:00 · 6 h' })).toBeInTheDocument();
});

test('a new booking stops where the next one starts', async () => {
  page();
  const track = screen.getByRole('button', { name: 'Book Mon 28 Dec' });
  track.getBoundingClientRect = () => ({ left: 0, width: 240, top: 0, height: 40, right: 240, bottom: 40, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.click(track, { clientX: 172, detail: 1 });
  expect(screen.getByRole('button', { name: 'From 17:00' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'To 18:00 · 1 h' })).toBeInTheDocument();
});

test('when the computer is taken now, Book time starts when it gets free', async () => {
  data.bookings = [bk('his', V, '2026-12-28', h(12), h(2))];
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  expect(screen.getByRole('button', { name: 'From 14:00' })).toBeInTheDocument();
});

test('Book time skips time that is taken soon and time without power', async () => {
  data.bookings = [bk('his', V, '2026-12-28', h(13), h(2))];
  power = published();
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  expect(screen.getByRole('button', { name: 'From 15:00' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'To 17:00 · 2 h' })).toBeInTheDocument();
});

test('for next week, Book time opens the first day you have nothing on, at your usual hours', async () => {
  data.bookings.push(bk('monday', M, '2027-01-04', h(9), h(3)), bk('late', V, '2027-01-06', h(1), h(1)));
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  expect(chosen()).toEqual(['Tue 5 Jan']);
  expect(screen.getByRole('button', { name: 'From 09:00' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'To 12:00 · 3 h' })).toBeInTheDocument();
});

test('free time of a day is listed without the bookings, the power cuts and what has passed', async () => {
  power = published();
  page();
  const mon = within(day('Mon 28 Dec'));
  expect(mon.getAllByRole('button', { name: /^Free/ }).map((x) => x.textContent)).toEqual(['13:00–18:00']);
  await userEvent.click(mon.getByRole('button', { name: /Free 13:00–18:00/ }));
  expect(chosen()).toEqual(['Mon 28 Dec']);
  expect(screen.getByRole('button', { name: 'From 13:00' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'To 18:00 · 5 h' })).toBeInTheDocument();
});

test('free time under an hour is listed only when there is no longer one', () => {
  data.bookings = [bk('a', V, '2026-12-31', h(1), h(11)), bk('b', V, '2026-12-31', h(12.5), h(5)), bk('c', V, '2027-01-01', h(0.5), h(24))];
  page();
  const free = (name: string) => within(day(name)).getAllByRole('button', { name: /^Free/ }).map((x) => x.textContent);
  expect(free('Thu 31 Dec')).toEqual(['00:00–01:00', '17:30–00:00']);
  expect(free('Fri 1 Jan')).toEqual(['00:00–00:30']);
});

test('power cuts that are over are left out of the words', () => {
  vi.setSystemTime(new Date('2026-12-28T16:10:00Z'));
  power = published();
  const { unmount } = page();
  expect(within(day('Mon 28 Dec')).getByText('No power 22:00–01:30')).toBeInTheDocument();
  unmount();
  power.cuts.pop();
  page();
  expect(within(day('Mon 28 Dec')).getByText('No more power cuts')).toBeInTheDocument();
});

test('a day opened from the keyboard opens at the usual hours, or where it is free', () => {
  page();
  fireEvent.click(screen.getByRole('button', { name: 'Book Thu 31 Dec' }), { detail: 0 });
  expect(screen.getByRole('button', { name: 'From 20:00' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(screen.getByRole('button', { name: 'Book Mon 28 Dec' }), { detail: 0 });
  expect(screen.getByRole('button', { name: 'From 12:30' })).toBeInTheDocument();
});

test('several days are booked at once, and one Undo takes them all back', async () => {
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  await userEvent.click(screen.getByRole('button', { name: 'Wed 6 Jan' }));
  await userEvent.click(screen.getByRole('button', { name: 'Thu 7 Jan' }));
  await pickOption('To', '22:00 · 2 h');
  await userEvent.click(screen.getByRole('button', { name: 'Book 3 days' }));
  expect(addBookings).toHaveBeenCalledWith([
    { starts_at: '2027-01-04T18:00:00.000Z', ends_at: '2027-01-04T20:00:00.000Z' },
    { starts_at: '2027-01-06T18:00:00.000Z', ends_at: '2027-01-06T20:00:00.000Z' },
    { starts_at: '2027-01-07T18:00:00.000Z', ends_at: '2027-01-07T20:00:00.000Z' },
  ]);
  expect(show).toHaveBeenCalledWith('Booked 3 days, 20:00–22:00', expect.any(Function));
  await show.mock.calls[0][1]();
  expect(deleteBookings).toHaveBeenCalledWith(['new0', 'new1', 'new2']);
});

test('of several days, the one that is taken is named, and nothing is booked until it is dropped', async () => {
  data.bookings.push(bk('wed', V, '2027-01-06', h(19), h(3)));
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  await userEvent.click(screen.getByRole('button', { name: 'Wed 6 Jan, not free' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Wed 6 Jan: Vlad has it 19:00–22:00.');
  await userEvent.click(screen.getByRole('button', { name: 'Book 2 days' }));
  expect(addBookings).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Wed 6 Jan, not free' }));
  await userEvent.click(screen.getByRole('button', { name: 'Book' }));
  expect(addBookings).toHaveBeenCalledTimes(1);
});

test("this week's times can be copied to an empty next week, except those already taken there", async () => {
  data.bookings.push(bk('mine2', M, '2026-12-31', h(9), h(2)), bk('his2', V, '2027-01-07', h(10), h(2)));
  page();
  expect(screen.queryByRole('button', { name: /Copy/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  await userEvent.click(screen.getByRole('button', { name: 'Copy my times from this week' }));
  expect(addBookings).toHaveBeenCalledWith([{ starts_at: '2027-01-05T18:00:00.000Z', ends_at: '2027-01-06T00:00:00.000Z' }]);
  await waitFor(() => expect(show).toHaveBeenCalledWith('Copied 1 booking. Taken by others: Thu 7 Jan, 09:00–11:00', expect.any(Function)));
  await show.mock.calls[0][1]();
  expect(deleteBookings).toHaveBeenCalledWith(['new0']);
});

test('copying is not offered once you have something next week', async () => {
  data.bookings.push(bk('there', M, '2027-01-05', h(9), h(2)));
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  expect(screen.queryByRole('button', { name: /Copy/ })).not.toBeInTheDocument();
});

test('a booking past midnight is saved with the right instants', async () => {
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  await userEvent.click(screen.getByRole('button', { name: 'Fri 1 Jan' }));
  await userEvent.click(screen.getByRole('button', { name: 'Mon 28 Dec' }));
  await pickOption('From', '22:00');
  await pickOption('To', '01:30 next day · 3 h 30 min');
  await userEvent.click(screen.getByRole('button', { name: 'Book' }));
  expect(addBookings).toHaveBeenCalledWith([{ starts_at: '2027-01-01T20:00:00.000Z', ends_at: '2027-01-01T23:30:00.000Z' }]);
  expect(reload).toHaveBeenCalled();
});

test('time someone else has is refused by name, before it is sent', async () => {
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  await pickOption('From', '17:00');
  await pickOption('To', '19:00 · 2 h');
  expect(screen.getByRole('alert')).toHaveTextContent('Vlad has it 18:00–22:00.');
  await userEvent.click(screen.getByRole('button', { name: 'Book' }));
  expect(addBookings).not.toHaveBeenCalled();
  // One tap takes the nearest time that is as long and free.
  await userEvent.click(screen.getByRole('button', { name: 'Next free: 22:00–00:00' }));
  expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  await userEvent.click(screen.getByRole('button', { name: 'Book' }));
  expect(addBookings).toHaveBeenCalledWith([{ starts_at: '2026-12-28T20:00:00.000Z', ends_at: '2026-12-28T22:00:00.000Z' }]);
});

test('hours and days that have passed are not offered', async () => {
  vi.setSystemTime(new Date('2026-12-30T10:10:00Z'));
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  expect((await optionsOf('From'))[0]).toBe('12:00');
  expect(screen.queryByRole('button', { name: 'Tue 29 Dec' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Thu 31 Dec' }));
  await userEvent.click(screen.getByRole('button', { name: 'Wed 30 Dec' }));
  expect((await optionsOf('From'))[0]).toBe('00:00');
});

test('hours that are taken or without power are marked in the list', async () => {
  power = published();
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  const hours = await optionsOf('From');
  expect(hours).toContain('12:30 · no power');
  expect(hours).toContain('17:30');
  expect(hours).toContain('18:00 · Vlad');
});

test('moving the start keeps the length', async () => {
  data.bookings = [];
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  expect(screen.getByRole('button', { name: 'To 20:00 · 2 h' })).toBeInTheDocument();
  await pickOption('From', '12:00');
  expect(screen.getByRole('button', { name: 'To 14:00 · 2 h' })).toBeInTheDocument();
});

test('when someone books the same time first, the form says so and shows the fresh schedule', async () => {
  addBookings.mockRejectedValue(new Error('Someone has already booked part of this time.'));
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  await userEvent.click(screen.getByRole('button', { name: 'Book' }));
  expect(await screen.findByText('Someone has already booked part of this time.')).toBeInTheDocument();
  expect(reload).toHaveBeenCalled();
});

test('your booking can be moved without clashing with itself', async () => {
  page();
  await userEvent.click(within(day('Tue 29 Dec')).getByRole('button', { name: /20:00–02:00/ }));
  expect(screen.getByRole('button', { name: 'Day Tomorrow' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'To 02:00 next day · 6 h' })).toBeInTheDocument();
  await pickOption('From', '21:00');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(saveBooking).toHaveBeenCalledWith({ id: 'mine', starts_at: '2026-12-29T19:00:00.000Z', ends_at: '2026-12-30T01:00:00.000Z' });
});

test('your booking can be deleted, and Undo brings it back', async () => {
  page();
  await userEvent.click(within(day('Tue 29 Dec')).getByRole('button', { name: /20:00–02:00/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(deleteRow).toHaveBeenCalledWith('pc_bookings', 'mine');
  await show.mock.calls[0][1]();
  expect(restoreRow).toHaveBeenCalledWith('pc_bookings', { id: 'mine' });
});

/** The page with its seven lines laid out: an hour is 10px wide, day `i` has its middle at y = 140 + 60i. */
const laidOut = () => {
  page();
  screen.getAllByRole('button', { name: /^Book \w{3} \d/ }).forEach((t, i) => {
    const top = 120 + 60 * i;
    t.getBoundingClientRect = () => ({ left: 0, width: 240, top, height: 40, right: 240, bottom: top + 40, x: 0, y: top, toJSON: () => ({}) });
  });
};
const track = (name: string) => screen.getByRole('button', { name: `Book ${name}` });
const spot = (dayNo: number, hour: number, pointerType = 'mouse') => ({ clientX: hour * 10, clientY: 140 + 60 * dayNo, pointerType, pointerId: 1, button: 0 });
/** Takes your booking (Tuesday 20:00–02:00) at 21:00 and carries it to a day and hour. */
const carry = (dayNo: number, hour: number) => {
  fireEvent.pointerDown(track('Tue 29 Dec'), spot(1, 21));
  fireEvent.pointerMove(track('Tue 29 Dec'), spot(dayNo, hour));
};
const drop = () => fireEvent.pointerUp(track('Tue 29 Dec'), { pointerType: 'mouse', pointerId: 1 });

test('dragging your booking to another day and hour moves it', async () => {
  laidOut();
  carry(3, 11);
  expect(screen.getByText('Thu 31 Dec, 10:00–16:00')).toBeInTheDocument();
  expect(saveBooking).not.toHaveBeenCalled();
  drop();
  expect(saveBooking).toHaveBeenCalledWith({ id: 'mine', starts_at: '2026-12-31T08:00:00.000Z', ends_at: '2026-12-31T14:00:00.000Z' });
  await waitFor(() => expect(reload).toHaveBeenCalled());
  expect(show).toHaveBeenCalledWith('Moved to Thu 31 Dec, 10:00–16:00', expect.any(Function));
});

test('a dragged booking lands on the half hour', () => {
  laidOut();
  carry(1, 20.3);
  drop();
  expect(saveBooking).toHaveBeenCalledWith({ id: 'mine', starts_at: '2026-12-29T17:30:00.000Z', ends_at: '2026-12-29T23:30:00.000Z' });
});

test('a dropped booking stays at its new time while it is being saved', async () => {
  let done = (_: unknown) => {};
  saveBooking.mockReturnValue(new Promise((r) => { done = r; }));
  laidOut();
  carry(3, 11);
  drop();
  expect(within(day('Thu 31 Dec')).getByText(/10:00–16:00/)).toHaveTextContent('You');
  expect(within(day('Tue 29 Dec')).getByText('Free all day')).toBeInTheDocument();
  await act(async () => done({ id: 'mine' }));
});

test('Undo puts a dragged booking back', async () => {
  laidOut();
  carry(3, 11);
  drop();
  await waitFor(() => expect(show).toHaveBeenCalled());
  await show.mock.calls[0][1]();
  expect(saveBooking).toHaveBeenLastCalledWith({ id: 'mine', starts_at: '2026-12-29T18:00:00.000Z', ends_at: '2026-12-30T00:00:00.000Z' });
});

test('a booking dragged onto time someone else has goes back, and the page says whose time it is', () => {
  laidOut();
  carry(0, 18);
  expect(screen.getByText('Vlad has it 18:00–22:00.')).toBeInTheDocument();
  drop();
  expect(saveBooking).not.toHaveBeenCalled();
  expect(show).toHaveBeenCalledWith('Vlad has it 18:00–22:00.');
  expect(within(day('Tue 29 Dec')).getByText(/20:00–02:00/)).toBeInTheDocument();
});

test('a booking dragged into the past goes back', () => {
  laidOut();
  carry(0, 5);
  drop();
  expect(saveBooking).not.toHaveBeenCalled();
  expect(show).toHaveBeenCalledWith('This time has already passed.');
});

test('when the move is refused by the database, the page says why and loads the fresh schedule', async () => {
  saveBooking.mockRejectedValue(new Error('Someone has already booked part of this time.'));
  laidOut();
  carry(3, 11);
  drop();
  await waitFor(() => expect(show).toHaveBeenCalledWith('Someone has already booked part of this time.'));
  expect(reload).toHaveBeenCalled();
  await waitFor(() => expect(within(day('Tue 29 Dec')).getByText(/20:00–02:00/)).toBeInTheDocument());
});

test("someone else's booking can't be dragged", () => {
  laidOut();
  fireEvent.pointerDown(track('Mon 28 Dec'), spot(0, 19));
  fireEvent.pointerMove(track('Mon 28 Dec'), spot(3, 11));
  fireEvent.pointerUp(track('Mon 28 Dec'), spot(3, 11));
  expect(saveBooking).not.toHaveBeenCalled();
});

test('letting go of a dragged booking does not open the form', () => {
  laidOut();
  carry(1, 15);
  drop();
  fireEvent.click(track('Tue 29 Dec'), { ...spot(1, 15), detail: 1 });
  expect(screen.queryByText('Book the computer')).not.toBeInTheDocument();
  expect(screen.queryByText('Your booking')).not.toBeInTheDocument();
});

test('a click on your booking, the mouse trembling a little, opens it and moves nothing', () => {
  laidOut();
  fireEvent.pointerDown(track('Tue 29 Dec'), spot(1, 21));
  fireEvent.pointerMove(track('Tue 29 Dec'), spot(1, 21.4));
  fireEvent.pointerUp(track('Tue 29 Dec'), spot(1, 21));
  fireEvent.click(track('Tue 29 Dec'), { ...spot(1, 21), detail: 1 });
  expect(screen.getByText('Your booking')).toBeInTheDocument();
  expect(saveBooking).not.toHaveBeenCalled();
});

test('Escape while dragging leaves the booking where it was', () => {
  laidOut();
  carry(3, 11);
  expect(screen.getByText('Thu 31 Dec, 10:00–16:00')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByText('Thu 31 Dec, 10:00–16:00')).not.toBeInTheDocument();
  drop();
  expect(saveBooking).not.toHaveBeenCalled();
});

test('a finger drags after holding the booking for a moment; moving at once scrolls the page', () => {
  vi.useFakeTimers({ now: new Date('2026-12-28T10:10:00Z'), toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  laidOut();
  const tue = track('Tue 29 Dec');
  fireEvent.pointerDown(tue, spot(1, 21, 'touch'));
  fireEvent.pointerMove(tue, spot(3, 11, 'touch'));
  expect(fireEvent.touchMove(tue)).toBe(true);
  act(() => { vi.advanceTimersByTime(1000); });
  fireEvent.pointerUp(tue, spot(3, 11, 'touch'));
  expect(saveBooking).not.toHaveBeenCalled();

  fireEvent.pointerDown(tue, spot(1, 21, 'touch'));
  act(() => { vi.advanceTimersByTime(300); });
  // The page must stay put under the finger from here on.
  expect(fireEvent.touchMove(tue)).toBe(false);
  fireEvent.pointerMove(tue, spot(3, 11, 'touch'));
  fireEvent.pointerUp(tue, spot(3, 11, 'touch'));
  expect(saveBooking).toHaveBeenCalledWith({ id: 'mine', starts_at: '2026-12-31T08:00:00.000Z', ends_at: '2026-12-31T14:00:00.000Z' });
});

/** Cuts on Monday 10:00–13:00 and 22:00–01:30, published for Monday and Tuesday. */
const published = (x: Partial<Power> = {}): Power => ({
  cuts: [
    { starts_at: kyivAt('2026-12-28', h(10)), ends_at: kyivAt('2026-12-28', h(13)) },
    { starts_at: kyivAt('2026-12-28', h(22)), ends_at: kyivAt('2026-12-28', h(25) + 30) },
  ],
  days: ['2026-12-28', '2026-12-29'], updatedAt: '2026-12-28T11:06:00+02:00', stale: false, ...x,
});

test('power cuts are on their days, one past midnight on both', () => {
  power = published();
  page();
  expect(within(day('Mon 28 Dec')).getByText('No power 10:00–13:00, 22:00–01:30')).toBeInTheDocument();
  expect(within(day('Tue 29 Dec')).getByText('No power until 01:30')).toBeInTheDocument();
  expect(within(day('Wed 30 Dec')).queryByText(/power/i)).not.toBeInTheDocument();
});

test('a power cut is drawn over the part of a booking it takes, not under it', () => {
  power = published();
  // 20:00–01:00 with the power gone from 22:00: the second half of the block on Monday, all of it on Tuesday.
  data.bookings = [bk('his', V, '2026-12-28', h(20), h(5))];
  page();
  const over = (name: string) => [...screen.getByRole('button', { name: `Book ${name}` }).querySelectorAll<HTMLElement>('i s')].map((x) => [x.style.left, x.style.width]);
  expect(over('Mon 28 Dec')).toEqual([['50%', '50%']]);
  expect(over('Tue 29 Dec')).toEqual([['0%', '100%']]);
});

test('a day without cuts and a day not published yet are told apart', () => {
  power = published({ cuts: [], days: ['2026-12-28'] });
  page();
  expect(within(day('Mon 28 Dec')).getByText('Power all day')).toBeInTheDocument();
  expect(within(day('Tue 29 Dec')).getByText('Power cuts not published yet')).toBeInTheDocument();
});

test('the status puts the computer and the power together', () => {
  power = published();
  const { unmount } = page();
  expect(screen.getByTestId('pc-now')).toHaveTextContent('Free, but no power until 13:00');
  unmount();
  data.bookings = [bk('his', V, '2026-12-28', h(12), h(4))];
  page();
  expect(screen.getByTestId('pc-now')).toHaveTextContent('Vlad has it, but no power until 13:00');
});

test('the status names what comes first, the next booking or the next cut', () => {
  power = published();
  power.cuts.shift();
  const { unmount } = page();
  expect(screen.getByTestId('pc-now')).toHaveTextContent('Free now until 18:00, then Vlad');
  unmount();
  data.bookings = [];
  page();
  expect(screen.getByTestId('pc-now')).toHaveTextContent('Free now until 22:00, then no power');
});

test('a cut that lasts to the end of what is published may go on', () => {
  power = published({ cuts: [{ starts_at: kyivAt('2026-12-28', h(10)), ends_at: kyivAt('2026-12-28', h(24)) }], days: ['2026-12-28'] });
  page();
  expect(screen.getByTestId('pc-now')).toHaveTextContent('no power until midnight at least');
});

test('a booking that a power cut falls on says so, for everyone', () => {
  power = published();
  data.bookings = [bk('his', V, '2026-12-28', h(20), h(5)), bk('mine', M, '2026-12-29', h(20), h(2))];
  page();
  expect(within(day('Mon 28 Dec')).getByText('no power 22:00–00:00').closest('span')!).toHaveTextContent('Vlad 20:00–01:00');
  expect(within(day('Tue 29 Dec')).getByText('no power 00:00–01:00').closest('span')!).toHaveTextContent('Vlad until 01:00');
  expect(within(day('Tue 29 Dec')).getByText(/20:00–22:00/)).not.toHaveTextContent('no power');
});

test('the form warns about a power cut inside the chosen time, and still lets you book', async () => {
  power = published();
  data.bookings = [];
  page();
  await userEvent.click(screen.getByRole('button', { name: 'Book time' }));
  await pickOption('From', '15:00');
  expect(screen.queryByText(/power cut in this time/)).not.toBeInTheDocument();
  await pickOption('To', '23:00 · 8 h');
  expect(screen.getByText('There is a power cut in this time: 22:00–23:00.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Book' }));
  expect(addBookings).toHaveBeenCalled();
});

test('an old schedule and a failed check are said out loud', () => {
  power = published({ stale: true });
  const { unmount } = page();
  expect(screen.getByText(/may be out of date/)).toBeInTheDocument();
  unmount();
  power = null;
  failed = true;
  page();
  expect(screen.getByText(/Couldn't load the power cuts/)).toBeInTheDocument();
});

test('dragging onto a power cut says so before and after the drop', async () => {
  power = published();
  laidOut();
  // To Monday 22:00, right after Vlad, over the cut from 22:00 to 01:30.
  carry(0, 23);
  expect(screen.getByText('Today, 22:00–04:00, no power 22:00–01:30')).toBeInTheDocument();
  drop();
  await waitFor(() => expect(show).toHaveBeenCalledWith('Moved to Today, 22:00–04:00, no power 22:00–01:30', expect.any(Function)));
});

test('the form opens on several days of next week when it is given them', async () => {
  const onSaved = vi.fn();
  render(<BookingDialog draft={{ date: '2027-01-04', dates: ['2027-01-04', '2027-01-06'], from: h(20), len: h(3) }} onClose={() => {}} onSaved={onSaved} />);
  expect(chosen()).toEqual(['Mon 4 Jan', 'Wed 6 Jan']);
  await userEvent.click(screen.getByRole('button', { name: 'Book 2 days' }));
  expect(onSaved).toHaveBeenCalledWith([expect.objectContaining({ id: 'new0' }), expect.objectContaining({ id: 'new1' })]);
});

test('a booking to change opens on the hours it is to move to', async () => {
  const mine = data.bookings[1];
  render(<BookingDialog draft={{ booking: mine, to: { dates: ['2026-12-30'], from: h(12), len: h(2) } }} onClose={() => {}} />);
  expect(screen.getByRole('button', { name: /^From 12:00/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(saveBooking).toHaveBeenCalledWith({ id: 'mine', starts_at: kyivAt('2026-12-30', h(12)), ends_at: kyivAt('2026-12-30', h(14)) });
});

test('whoever opened the booking form hears when what it booked is undone', async () => {
  const onUndone = vi.fn();
  render(<BookingDialog draft={{ date: '2027-01-04', from: h(20), len: h(3) }} onClose={() => {}} onUndone={onUndone} />);
  await userEvent.click(screen.getByRole('button', { name: 'Book' }));
  await show.mock.calls[0][1]();
  expect(onUndone).toHaveBeenCalledTimes(1);
});
