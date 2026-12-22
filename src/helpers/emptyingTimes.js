import dayjs from 'dayjs';

const EMPTYING_MINUTES = 30;

/** Start plus 30 minutes, capped at 23:59: the server needs end after start. */
export const endTimeFor = startTime => {
  const [hour, minute] = startTime.split(':').map(Number);
  const start = dayjs().hour(hour).minute(minute);
  const end = start.add(EMPTYING_MINUTES, 'minute');
  return end.isSame(start, 'day') ? end.format('HH:mm') : '23:59';
};

export const getDefaultTimes = (now = new Date()) => {
  const start_time = dayjs(now).format('HH:mm');
  return { start_time, end_time: endTimeFor(start_time) };
};
