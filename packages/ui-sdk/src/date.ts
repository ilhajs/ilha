// Date utilities (port of `@ui-sdk/solid`'s `date`: a pure re-export of
// `@ui-sdk/core/date`, no reactivity involved).
export {
  addDays,
  addMonths,
  addYears,
  clampDate,
  dateFormatter,
  dateParts,
  datePattern,
  daysBetween,
  daysInMonth,
  endOfMonth,
  endOfWeek,
  firstDayOfWeek,
  formatDate,
  formatDateRange,
  formatDateToParts,
  isISODate,
  isSameMonth,
  isoDate,
  monthGrid,
  monthNames,
  parseDate,
  startOfMonth,
  startOfWeek,
  toISODate,
  todayDate,
  weekday,
  weekdayNames,
} from "@ui-sdk/core/date";

export type {
  DateField,
  DateParts,
  DatePattern,
  ISODate,
} from "@ui-sdk/core/date";
