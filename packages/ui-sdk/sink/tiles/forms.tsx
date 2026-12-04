import { atom, untrack } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { Button } from "../../src/button.tsx";
import {
  Checkbox,
  CheckboxGroup,
  CheckboxIndicator,
} from "../../src/checkbox.tsx";
import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxItemText,
  ComboboxLabel,
  ComboboxList,
  ComboboxValue,
  createComboboxController,
} from "../../src/combobox.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "../../src/field.tsx";
import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from "../../src/file-input.tsx";
import { Input, InputClear, InputGroup } from "../../src/input.tsx";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "../../src/number-input.tsx";
import {
  OTPInput,
  OTPInputGroup,
  OTPInputSeparator,
  OTPInputSlot,
} from "../../src/otp-input.tsx";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "../../src/password-input.tsx";
import { Radio, RadioGroup, RadioIndicator } from "../../src/radio.tsx";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "../../src/segmented-control.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIcon,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../../src/select.tsx";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "../../src/slider.tsx";
import { Switch, SwitchThumb } from "../../src/switch.tsx";
import { Textarea } from "../../src/textarea.tsx";
import { Toggle, ToggleGroup } from "../../src/toggle.tsx";
// Ported from vercel-labs/ui apps/docs/app/sink/tiles/forms.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import {
  AirplaneLandingIcon,
  AirplaneTakeoffIcon,
  ArmchairIcon,
  ArrowRightIcon,
  ArrowsLeftRightIcon,
  BankIcon,
  BarbellIcon,
  BedIcon,
  CaretDownIcon,
  CheckCircleIcon,
  CheckIcon,
  CircleNotchIcon,
  CoffeeIcon,
  CoinsIcon,
  CreditCardIcon,
  EyeIcon,
  EyeSlashIcon,
  FilePdfIcon,
  HeartIcon,
  IdentificationCardIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  MoonIcon,
  PawPrintIcon,
  PlusIcon,
  SeatIcon,
  StarIcon,
  SuitcaseRollingIcon,
  SwimmingPoolIcon,
  TicketIcon,
  VanIcon,
  XIcon,
} from "../icons";
import type { Tile } from "../types";

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A press handler for a submit Button: pending only when the form is valid, so invalid forms still show their errors. */
const submitWhenValid = (
  event: { currentTarget: EventTarget },
  work: () => Promise<void>
) => {
  const form = (event.currentTarget as HTMLElement).closest("form");
  if (form && !form.checkValidity()) {
    return;
  }
  return work();
};

function Spinner({ size = 16 }: { size?: number }) {
  return (
    <CircleNotchIcon class="fm-spin" size={size} weight="bold" aria-hidden />
  );
}

/* 1. Checkout card form */

const countries = [
  { value: "pt", label: "Portugal" },
  { value: "jp", label: "Japan" },
  { value: "us", label: "United States" },
  { value: "ca", label: "Canada" },
  { value: "de", label: "Germany" },
];

function Checkout() {
  const card = atom("");
  const paid = atom(false);
  return (
    <form class="fm-pay" onsubmit={(event) => event.preventDefault()}>
      <header class="fm-pay-head">
        <div>
          <p class="fm-pay-route">
            Lisbon <ArrowRightIcon size={14} weight="bold" aria-hidden /> Tokyo
          </p>
          <p class="fm-pay-meta">2 travelers · Oct 9 – 23</p>
        </div>
        <p class="fm-pay-total">$1,284.60</p>
      </header>

      <Field name="cardholder" class="fm-field">
        <div class="fm-field-head">
          <FieldLabel class="b-label">Name on card</FieldLabel>
          <FieldError class="fm-error" match="valueMissing">
            Required
          </FieldError>
        </div>
        <Input
          class="b-input fm-input"
          autocomplete="cc-name"
          placeholder="Maya Okafor"
          required
        />
      </Field>

      <Field name="card" class="fm-field">
        <div class="fm-field-head">
          <FieldLabel class="b-label">Card number</FieldLabel>
          <FieldError class="fm-error" match="valueMissing">
            Required
          </FieldError>
          <FieldError class="fm-error" match="patternMismatch">
            Needs 16 digits
          </FieldError>
        </div>
        <InputGroup class="b-input fm-input-group">
          <CreditCardIcon size={14} weight="fill" aria-hidden />
          <Input
            class="fm-bare-input fm-mono"
            value={card()}
            onValueChange={(value, details) => {
              const digits = value.replace(/\D/g, "");
              if (digits.length > 16) {
                return details.cancel();
              }
              card.set(digits.replace(/(\d{4})(?=\d)/g, "$1 "));
            }}
            {...{ inputmode: "numeric" }}
            autocomplete="cc-number"
            placeholder="1234 1234 1234 1234"
            pattern="\d{4} \d{4} \d{4} \d{4}"
            required
          />
        </InputGroup>
      </Field>

      <div class="fm-pay-row">
        <Field name="expiry" class="fm-field">
          <div class="fm-field-head">
            <FieldLabel class="b-label">Expires</FieldLabel>
            <FieldError class="fm-error">Invalid</FieldError>
          </div>
          <Input
            class="b-input fm-input fm-mono"
            autocomplete="cc-exp"
            placeholder="MM / YY"
            pattern="(0[1-9]|1[0-2]) ?/ ?\d{2}"
            maxlength={7}
            required
          />
        </Field>
        <Field name="cvc" class="fm-field">
          <div class="fm-field-head">
            <FieldLabel class="b-label">CVC</FieldLabel>
            <FieldError class="fm-error">Invalid</FieldError>
          </div>
          <Input
            class="b-input fm-input fm-mono"
            autocomplete="cc-csc"
            {...{ inputmode: "numeric" }}
            placeholder="123"
            pattern="\d{3,4}"
            maxlength={4}
            required
          />
        </Field>
        <Field name="country" class="fm-field fm-pay-country">
          <div class="fm-field-head">
            <FieldLabel class="b-label">Billing country</FieldLabel>
            <FieldError class="fm-error" match="valueMissing">
              Required
            </FieldError>
          </div>
          <Select items={countries} required placeholder="Choose">
            <SelectTrigger class="b-input fm-trigger">
              <SelectValue class="fm-trigger-value" />
              <CaretDownIcon size={14} weight="bold" aria-hidden />
            </SelectTrigger>
            <SelectContent class="b-pop fm-pop" sideOffset={6}>
              {countries.map((country) => (
                <SelectItem
                  key={country.value}
                  value={country.value}
                  class="b-item fm-option"
                >
                  {country.label}
                  <SelectItemIndicator class="fm-option-check">
                    <CheckIcon size={14} weight="bold" />
                  </SelectItemIndicator>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <label class="fm-check-row">
        <Checkbox name="save-card" defaultChecked class="fm-box">
          <CheckboxIndicator class="fm-box-mark">
            <CheckIcon size={14} weight="bold" />
          </CheckboxIndicator>
        </Checkbox>
        Save card for future bookings
      </label>

      <Button
        type="submit"
        class="b-btn fm-pay-btn"
        data-variant="primary"
        data-done={paid() || undefined}
        pendingAnnouncement="Processing payment"
        onclick={(event) =>
          submitWhenValid(event, async () => {
            await wait(1200);
            paid.set(true);
            setTimeout(() => paid.set(false), 2400);
          })
        }
      >
        {(state) =>
          state.pending ? (
            <>
              <Spinner size={14} /> Processing…
            </>
          ) : paid() ? (
            <>
              <CheckIcon size={14} weight="bold" aria-hidden /> Payment approved
            </>
          ) : (
            <>
              <LockSimpleIcon size={14} weight="fill" aria-hidden /> Pay now
            </>
          )
        }
      </Button>
    </form>
  );
}

/* 2. Flight search: two airport comboboxes, a trip type and a search button */

const airports = [
  { code: "SFO", city: "San Francisco", country: "United States" },
  { code: "SEA", city: "Seattle", country: "United States" },
  { code: "JFK", city: "New York", country: "United States" },
  { code: "MEX", city: "Mexico City", country: "Mexico" },
  { code: "CDG", city: "Paris", country: "France" },
  { code: "AMS", city: "Amsterdam", country: "Netherlands" },
  { code: "KEF", city: "Reykjavík", country: "Iceland" },
  { code: "CPT", city: "Cape Town", country: "South Africa" },
  { code: "ICN", city: "Seoul", country: "South Korea" },
  { code: "SYD", city: "Sydney", country: "Australia" },
];
const airportLabel = (code: string | null) => {
  const airport = airports.find((item) => item.code === code);
  return airport ? `${airport.city} (${airport.code})` : "";
};

type AirportProps = {
  label: string;
  icon: JSX.Element;
  value: string | null;
  query: string;
  onValueChange: (value: string | null) => void;
  onQueryChange: (query: string) => void;
  controller?: ReturnType<typeof createComboboxController<string>>;
};

function AirportField({
  label,
  icon,
  value,
  query,
  onValueChange,
  onQueryChange,
  controller,
}: AirportProps) {
  const box = atom<HTMLDivElement | null>(null);
  return (
    <Combobox
      value={value}
      onValueChange={(next) => onValueChange(next as string | null)}
      query={query}
      onQueryChange={onQueryChange}
      itemToLabel={(code) => airportLabel(code as string)}
      autoHighlight
      controller={controller}
    >
      <div
        class="fm-ap"
        ref={(el) => {
          const node = el as HTMLDivElement | null;
          /* Upstream is `ref={setBox}`: React bails out on an equal set, but this ref fires (null, node) on every render, so only adopt a real node and never the detach null. */ if (
            node !== null &&
            untrack(() => box()) !== node
          ) {
            box.set(node);
          }
        }}
      >
        {icon}
        <div class="fm-ap-text">
          <ComboboxLabel class="fm-ap-label">{label}</ComboboxLabel>
          <ComboboxInput class="fm-ap-input" placeholder="City or airport" />
        </div>
      </div>
      <ComboboxContent
        anchor={box()}
        sideOffset={6}
        align="start"
        class="b-pop fm-ap-pop"
      >
        <ComboboxEmpty class="fm-empty">No airports match.</ComboboxEmpty>
        <ComboboxList class="fm-list">
          {airports.map((airport) => (
            <ComboboxItem
              key={airport.code}
              value={airport.code}
              label={airportLabel(airport.code)}
              keywords={[airport.code, airport.country]}
              class="b-item fm-ap-item"
            >
              <span class="fm-ap-code">{airport.code}</span>
              <span class="fm-ap-city">
                {airport.city}
                <span>{airport.country}</span>
              </span>
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function FlightSearch() {
  const trip = atom("round");
  const from = atom<string | null>("SFO");
  const fromQuery = atom(airportLabel("SFO"));
  const to = atom<string | null>(null);
  const toQuery = atom("");
  const result = atom("");
  const toController = createComboboxController();
  const swap = () => {
    const prevFrom = from();
    const prevFromQuery = fromQuery();
    from.set(to());
    to.set(prevFrom);
    fromQuery.set(toQuery());
    toQuery.set(prevFromQuery);
    result.set("");
  };
  return (
    <div class="fm-search">
      <SegmentedControl
        aria-label="Trip type"
        value={trip()}
        onValueChange={(value) => value && trip.set(value)}
        class="fm-seg"
      >
        <SegmentedControlIndicator class="fm-seg-indicator" />
        <SegmentedControlItem value="round" class="fm-seg-item">
          Round trip
        </SegmentedControlItem>
        <SegmentedControlItem value="oneway" class="fm-seg-item">
          One way
        </SegmentedControlItem>
        <SegmentedControlItem value="multi" class="fm-seg-item">
          Multi-city
        </SegmentedControlItem>
      </SegmentedControl>
      <div class="fm-search-bar">
        <AirportField
          label="From"
          icon={<AirplaneTakeoffIcon size={16} weight="fill" aria-hidden />}
          value={from()}
          query={fromQuery()}
          onValueChange={(value) => {
            from.set(value);
            result.set("");
          }}
          onQueryChange={(query) => fromQuery.set(query)}
        />
        <button
          type="button"
          class="fm-swap"
          aria-label="Swap origin and destination"
          onclick={swap}
        >
          <ArrowsLeftRightIcon size={16} weight="bold" />
        </button>
        <AirportField
          label="To"
          icon={<AirplaneLandingIcon size={16} weight="fill" aria-hidden />}
          value={to()}
          query={toQuery()}
          onValueChange={(value) => {
            to.set(value);
            result.set("");
          }}
          onQueryChange={(query) => toQuery.set(query)}
          controller={toController}
        />
        <Button
          class="b-btn fm-search-btn"
          data-variant="primary"
          pendingAnnouncement="Searching flights"
          onclick={async () => {
            const origin = from();
            const destination = to();
            if (!origin || !destination) {
              result.set("Choose both airports first.");
              if (!destination) {
                toController.focus();
              }
              return;
            }
            result.set("");
            await wait(1000);
            const seed = [...origin, ...destination].reduce(
              (sum, char) => sum + char.charCodeAt(0),
              0
            );
            const way =
              trip() === "oneway"
                ? "one-way"
                : trip() === "multi"
                  ? "multi-city"
                  : "round-trip";
            result.set(
              `${(seed % 40) + 14} ${way} fares from $${300 + ((seed * 7) % 520)}`
            );
          }}
        >
          {(state) =>
            state.pending ? (
              <>
                <Spinner /> Searching
              </>
            ) : (
              <>
                <MagnifyingGlassIcon size={16} weight="bold" aria-hidden />{" "}
                Search
              </>
            )
          }
        </Button>
      </div>
      <p class="fm-search-status" role="status">
        {result()}
      </p>
    </div>
  );
}

/* 3. Seat map: a single-select toggle group laid out like a cabin */

const seatRows = Array.from({ length: 14 }, (_, index) => index + 11);
const seatLetters = ["A", "B", "C", "D", "E", "F"];
const takenSeats = new Set(
  "11A 11B 12C 12D 13B 13F 14A 14B 15E 16F 17C 17D 17E 18A 18F 19B 19F 20A 20C 21D 21E 22A 22F 23B 23C 24D 24E".split(
    " "
  )
);
const legroomRows = new Set([11, 16]);
const seatInfo = (id: string) => {
  const row = Number(id.slice(0, -1));
  const letter = id.slice(-1);
  const kind = "AF".includes(letter)
    ? "Window"
    : "CD".includes(letter)
      ? "Aisle"
      : "Middle";
  const price = legroomRows.has(row) ? 46 : kind === "Middle" ? 18 : 24;
  return { kind, price, legroom: legroomRows.has(row) };
};

function SeatMap() {
  const seat = atom<string[]>(["16C"]);
  const held = atom("");
  const chosen = seat()[0];
  const info = chosen ? seatInfo(chosen) : null;
  return (
    <div class="fm-cabin-map">
      <div class="fm-plane">
        <ToggleGroup
          aria-label="Seats, rows 11 to 24"
          value={seat()}
          onValueChange={(value) => {
            seat.set(value);
            held.set("");
          }}
          class="fm-seats"
        >
          {seatLetters.map((letter, line) => (
            <span
              key={letter}
              aria-hidden
              class="fm-seat-letter"
              style={{ gridRow: line < 3 ? line + 1 : line + 2 }}
            >
              {letter}
            </span>
          ))}
          {seatRows.map((row) => (
            <span
              key={row}
              aria-hidden
              class="fm-seat-row"
              data-far={row > 16 || undefined}
              style={{ gridColumn: row - 9, gridRow: 4 }}
            >
              {row}
            </span>
          ))}
          {seatLetters.flatMap((letter, line) =>
            seatRows.map((row) => {
              const id = `${row}${letter}`;
              const taken = takenSeats.has(id);
              return (
                <Toggle
                  key={id}
                  value={id}
                  disabled={taken}
                  aria-label={`Seat ${id}, ${seatInfo(id).kind.toLowerCase()}${taken ? ", taken" : ""}`}
                  class="fm-seat"
                  data-legroom={legroomRows.has(row) || undefined}
                  data-far={row > 16 || undefined}
                  style={{
                    gridColumn: row - 9,
                    gridRow: line < 3 ? line + 1 : line + 2,
                  }}
                />
              );
            })
          )}
        </ToggleGroup>
      </div>
      <div class="fm-seat-panel">
        <p class="fm-seat-id">{chosen ?? "—"}</p>
        <p class="fm-seat-kind">
          {info
            ? `${info.kind}${info.legroom ? " · extra legroom" : ""}`
            : "Pick an open seat"}
        </p>
        <p class="fm-seat-price">{info ? `$${info.price}` : ""}</p>
        <Button
          class="b-btn fm-seat-btn"
          data-variant="primary"
          disabled={!chosen}
          onclick={async () => {
            await wait(900);
            held.set(chosen ?? "");
          }}
        >
          {(state) =>
            state.pending ? (
              <>
                <Spinner /> Holding
              </>
            ) : held() && held() === chosen ? (
              <>
                <CheckIcon size={16} weight="bold" aria-hidden /> Seat held
              </>
            ) : (
              "Hold seat"
            )
          }
        </Button>
      </div>
    </div>
  );
}

/* 4. Alerts: checkbox groups with a parent, a switch and an async save */

type Option = { value: string; label: string };

function AlertGroup({
  title,
  items,
  initial,
}: {
  title: string;
  items: Option[];
  initial: string[];
}) {
  const value = atom(initial);
  return (
    <CheckboxGroup
      aria-label={title}
      value={value()}
      onValueChange={(next) => value.set(next)}
      allValues={items.map((item) => item.value)}
      class="fm-al-group"
    >
      <label class="fm-al-parent">
        <Checkbox parent class="fm-box">
          <CheckboxIndicator
            class="fm-box-mark"
            render={(props, state) => (
              <span {...props}>
                {state.indeterminate ? (
                  <MinusIcon size={14} weight="bold" />
                ) : (
                  <CheckIcon size={14} weight="bold" />
                )}
              </span>
            )}
          />
        </Checkbox>
        <span class="fm-al-title">{title}</span>
        <span class="fm-al-count">
          {value().length} of {items.length}
        </span>
      </label>
      <div class="fm-al-children">
        {items.map((item) => (
          <label key={item.value} class="fm-al-row">
            <Checkbox value={item.value} class="fm-box">
              <CheckboxIndicator class="fm-box-mark">
                <CheckIcon size={14} weight="bold" />
              </CheckboxIndicator>
            </Checkbox>
            {item.label}
          </label>
        ))}
      </div>
    </CheckboxGroup>
  );
}

function Alerts() {
  const quiet = atom(true);
  const saved = atom(false);
  return (
    <div class="fm-alerts">
      <div class="fm-alerts-head">
        <p class="fm-alerts-title">Notifications</p>
        <p class="fm-alerts-sub">Sent to your phone and inbox</p>
      </div>
      <AlertGroup
        title="Trip updates"
        initial={["gate", "delay", "boarding"]}
        items={[
          { value: "gate", label: "Gate changes" },
          { value: "delay", label: "Delays over 30 min" },
          { value: "boarding", label: "Boarding calls" },
          { value: "belt", label: "Baggage belt" },
        ]}
      />
      <AlertGroup
        title="Price drops"
        initial={[]}
        items={[
          { value: "routes", label: "Watched routes" },
          { value: "stays", label: "Hotels on your list" },
        ]}
      />
      <label class="fm-quiet">
        <span class="fm-quiet-text">
          <span>Quiet hours</span>
          <span class="fm-quiet-detail">Hold alerts 10 pm – 7 am</span>
        </span>
        <Switch
          checked={quiet()}
          onCheckedChange={(next) => {
            quiet.set(next);
            saved.set(false);
          }}
          class="fm-sq-switch"
        >
          <SwitchThumb class="fm-sq-thumb">
            <MoonIcon size={14} weight="fill" aria-hidden />
          </SwitchThumb>
        </Switch>
      </label>
      <Button
        class="b-btn fm-alerts-save"
        data-variant="primary"
        onclick={async () => {
          await wait(900);
          saved.set(true);
        }}
      >
        {(state) =>
          state.pending ? (
            <>
              <Spinner size={14} /> Saving
            </>
          ) : saved() ? (
            <>
              <CheckIcon size={14} weight="bold" aria-hidden /> Preferences
              saved
            </>
          ) : (
            "Save preferences"
          )
        }
      </Button>
    </div>
  );
}

/* 5. Cabin: card radios */

const cabins = [
  { value: "economy", label: "Economy", price: "$412", icon: SeatIcon },
  { value: "premium", label: "Premium", price: "$689", icon: ArmchairIcon },
  { value: "business", label: "Business", price: "$1,940", icon: BedIcon },
];

function Cabin() {
  return (
    <RadioGroup defaultValue="premium" aria-label="Cabin" class="fm-cabins">
      {cabins.map(({ value, label, price, icon: Icon }) => (
        <label key={value} class="fm-cabin">
          <span class="fm-cabin-top">
            <Icon size={16} weight="fill" aria-hidden />
            <Radio value={value} class="fm-dot">
              <RadioIndicator class="fm-dot-in" />
            </Radio>
          </span>
          <span class="fm-cabin-name">{label}</span>
          <span class="fm-cabin-price">{price}</span>
        </label>
      ))}
    </RadioGroup>
  );
}

/* 6. Verify: OTP with auto-check on complete and an async resend */

function Verify() {
  const status = atom<"idle" | "checking" | "ok">("idle");
  return (
    <div class="fm-otp">
      <p class="fm-otp-lead">Code sent to +1 415 ••• 0192</p>
      <OTPInput
        maxLength={6}
        aria-label="Verification code"
        class="fm-otp-root"
        onValueChange={() => status.set("idle")}
        onValueCommit={() => {
          status.set("checking");
          setTimeout(
            () =>
              status.update((current) =>
                current === "checking" ? "ok" : current
              ),
            900
          );
        }}
      >
        <OTPInputGroup class="fm-otp-group">
          {[0, 1, 2].map((index) => (
            <OTPInputSlot key={index} index={index} class="fm-slot" />
          ))}
        </OTPInputGroup>
        <OTPInputSeparator class="fm-otp-sep" />
        <OTPInputGroup class="fm-otp-group">
          {[3, 4, 5].map((index) => (
            <OTPInputSlot key={index} index={index} class="fm-slot" />
          ))}
        </OTPInputGroup>
      </OTPInput>
      <div class="fm-otp-foot">
        <p class="fm-otp-status" role="status" data-state={status()}>
          {status() === "checking" ? (
            <>
              <Spinner size={14} /> Checking
            </>
          ) : status() === "ok" ? (
            <>
              <CheckCircleIcon size={14} weight="fill" aria-hidden /> Verified
            </>
          ) : (
            "Didn’t get it?"
          )}
        </p>
        <Button
          class="b-btn fm-otp-resend"
          data-variant="ghost"
          onclick={() => wait(900)}
        >
          {(state) =>
            state.pending ? (
              <>
                <Spinner size={14} /> Sending
              </>
            ) : (
              "Resend code"
            )
          }
        </Button>
      </div>
    </div>
  );
}

/* 7. New password */

const passwordRules = [
  { label: "8+ characters", test: (value: string) => value.length >= 8 },
  { label: "A number", test: (value: string) => /\d/.test(value) },
  { label: "A symbol", test: (value: string) => /[^\w\s]/.test(value) },
];
const strengthWords = ["Too short", "Weak", "Fair", "Good", "Strong"];

function NewPassword() {
  const password = atom("lagos2026");
  const passed = passwordRules.filter((rule) => rule.test(password())).length;
  const score = password()
    ? Math.min(4, passed + (password().length >= 12 ? 1 : 0))
    : 0;
  return (
    <Field name="new-password" class="fm-pw">
      <div class="fm-field-head">
        <FieldLabel class="b-label">New password</FieldLabel>
        <span class="fm-pw-word" data-score={score}>
          {strengthWords[score]}
        </span>
      </div>
      <PasswordInput
        value={password()}
        onValueChange={(next) => password.set(next)}
        autoComplete="new-password"
        class="fm-pw-box"
      >
        <PasswordInputControl class="fm-bare-input fm-pw-input" />
        <PasswordInputToggle aria-label="Show password" class="fm-pw-eye">
          {(state) =>
            state.visible ? (
              <EyeSlashIcon size={16} weight="bold" />
            ) : (
              <EyeIcon size={16} weight="bold" />
            )
          }
        </PasswordInputToggle>
      </PasswordInput>
      <div class="fm-pw-meter" data-score={score} aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <ul class="fm-pw-rules" aria-label="Password rules">
        {passwordRules.map((rule) => {
          const met = rule.test(password());
          return (
            <li key={rule.label} data-met={met || undefined}>
              {met ? (
                <CheckIcon size={16} weight="bold" aria-hidden />
              ) : (
                <span class="fm-pw-dot" aria-hidden />
              )}
              <span class="fm-sr">{met ? "Done: " : "To do: "}</span>
              {rule.label}
            </li>
          );
        })}
      </ul>
    </Field>
  );
}

/* 8. Nights: a big stepper */

const checkIn = new Date(2026, 7, 14);
const shortDate = (date: Date) =>
  date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

function Nights() {
  const nights = atom<number | null>(3);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkIn.getDate() + (nights() ?? 0));
  return (
    <div class="fm-nights">
      <NumberInput
        value={nights()}
        onValueChange={(next) => nights.set(next)}
        min={1}
        max={21}
        class="fm-nights-root"
      >
        <NumberInputGroup class="fm-nights-group">
          <NumberInputDecrement aria-label="One night fewer" class="fm-round">
            <MinusIcon size={16} weight="bold" />
          </NumberInputDecrement>
          <span class="fm-nights-num">
            <NumberInputControl aria-label="Nights" class="fm-nights-input" />
            <span class="fm-nights-unit">
              {nights() === 1 ? "night" : "nights"}
            </span>
          </span>
          <NumberInputIncrement aria-label="One more night" class="fm-round">
            <PlusIcon size={16} weight="bold" />
          </NumberInputIncrement>
        </NumberInputGroup>
      </NumberInput>
      <p class="fm-nights-dates">
        {shortDate(checkIn)} → {nights() ? shortDate(checkOut) : "…"}
      </p>
    </div>
  );
}

/* 9. Fare range: a two-thumb slider over a histogram */

const fareBuckets = [
  3, 6, 11, 18, 26, 31, 28, 34, 30, 24, 21, 17, 19, 14, 11, 9, 8, 6, 7, 5, 4, 3,
  4, 2, 2, 1, 1, 1,
];
const fareMin = 100;
const fareStep = 50;

function FareRange() {
  const range = atom([300, 850]);
  const inRange = (index: number) => {
    const price = fareMin + index * fareStep;
    return price >= range()[0] && price < range()[1];
  };
  const shown = fareBuckets.reduce(
    (sum, count, index) => sum + (inRange(index) ? count : 0),
    0
  );
  const total = fareBuckets.reduce((sum, count) => sum + count, 0);
  const peak = Math.max(...fareBuckets);
  return (
    <Field class="fm-fare">
      <Slider
        value={range()}
        onValueChange={(value) => range.set(value as number[])}
        min={fareMin}
        max={fareMin + fareBuckets.length * fareStep}
        step={fareStep}
        minStepsBetweenThumbs={2}
        format={{
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        }}
        locale="en-US"
        class="fm-fare-slider"
      >
        <div class="fm-field-head">
          <FieldLabel class="b-label">Fare per person</FieldLabel>
          <SliderValue class="fm-fare-value" />
        </div>
        <div class="fm-hist" aria-hidden>
          {fareBuckets.map((count, index) => (
            <i
              key={index}
              style={{ height: `${(count / peak) * 100}%` }}
              data-in={inRange(index) || undefined}
            />
          ))}
        </div>
        <SliderControl class="fm-fare-control">
          <SliderTrack class="fm-fare-track">
            <SliderIndicator class="fm-fare-fill" />
            <SliderThumb
              index={0}
              aria-label="Lowest fare"
              class="fm-fare-thumb"
            />
            <SliderThumb
              index={1}
              aria-label="Highest fare"
              class="fm-fare-thumb"
            />
          </SliderTrack>
        </SliderControl>
      </Slider>
      <FieldDescription class="fm-fare-count">
        {shown} of {total} flights in range
      </FieldDescription>
    </Field>
  );
}

/* 10. Requests: a growing textarea with a counter and quick adds */

const requestChips = ["Late check-in", "Quiet room", "Extra pillows"];

function Requests() {
  const note = atom("Arriving on the 23:40 train from Milan.");
  return (
    <Field name="requests" class="fm-req">
      <div class="fm-field-head">
        <FieldLabel class="b-label">Special requests</FieldLabel>
        <FieldDescription
          class="fm-req-count"
          data-full={note().length >= 180 || undefined}
        >
          {note().length}/200
        </FieldDescription>
      </div>
      <Textarea
        value={note()}
        onValueChange={(next) => note.set(next)}
        maxlength={200}
        autoResize
        placeholder="Anything that helps the hotel prepare"
        class="b-input fm-req-area"
      />
      <div class="fm-req-chips">
        {requestChips.map((chip) => {
          const added = note().includes(chip);
          return (
            <button
              key={chip}
              type="button"
              class="fm-chip"
              disabled={added}
              onclick={() =>
                note.update((current) =>
                  `${current.trim()} ${chip}.`.trim().slice(0, 200)
                )
              }
            >
              {added ? (
                <CheckIcon size={14} weight="bold" aria-hidden />
              ) : (
                <PlusIcon size={14} weight="bold" aria-hidden />
              )}
              {chip}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/* 11. Passport upload */

function Passport() {
  return (
    <Field class="fm-doc">
      <FieldLabel class="b-label">Passport photo page</FieldLabel>
      <FileInput
        name="passport"
        accept={["image/*", ".pdf"]}
        maxSize={10_000_000}
        class="fm-doc-root"
      >
        {({ value }) =>
          value.length ? (
            <FileInputList aria-label="Passport scan" class="fm-doc-list">
              <FileInputItem class="fm-doc-file">
                {({ file }) => (
                  <>
                    <span class="fm-doc-icon">
                      <FilePdfIcon size={16} weight="fill" aria-hidden />
                    </span>
                    <span class="fm-doc-name">
                      {file.name}
                      <span>{formatFileSize(file.size)} · ready to send</span>
                    </span>
                    <FileInputItemRemove class="fm-icon-btn">
                      <XIcon size={16} weight="bold" aria-hidden />
                    </FileInputItemRemove>
                  </>
                )}
              </FileInputItem>
            </FileInputList>
          ) : (
            <FileInputDropzone class="fm-doc-drop">
              <span class="fm-doc-glyph">
                <IdentificationCardIcon size={16} weight="fill" aria-hidden />
              </span>
              <span class="fm-doc-hint">Drop a scan here</span>
              <FileInputTrigger class="b-btn fm-doc-browse">
                Browse
              </FileInputTrigger>
            </FileInputDropzone>
          )
        }
      </FileInput>
      <FieldDescription class="fm-doc-desc">
        JPG, PNG or PDF, up to 10 MB.
      </FieldDescription>
    </Field>
  );
}

/* 12. Amenities: a multiple select */

const amenities = [
  {
    value: "breakfast",
    label: "Breakfast included",
    icon: CoffeeIcon,
    share: 0.58,
  },
  { value: "pool", label: "Pool", icon: SwimmingPoolIcon, share: 0.34 },
  { value: "gym", label: "Gym", icon: BarbellIcon, share: 0.61 },
  { value: "pets", label: "Pets welcome", icon: PawPrintIcon, share: 0.27 },
  { value: "shuttle", label: "Airport shuttle", icon: VanIcon, share: 0.22 },
];

function Amenities() {
  const value = atom<string[]>(["breakfast", "pool"]);
  const count = Math.round(
    amenities.reduce(
      (total, item) =>
        value().includes(item.value) ? total * item.share : total,
      640
    )
  );
  return (
    <div class="fm-am">
      <Select
        multiple
        items={amenities.map(({ value, label }) => ({ value, label }))}
        value={value()}
        onValueChange={(next) => value.set(next)}
        placeholder="Any amenities"
      >
        <SelectLabel class="b-label">Hotel amenities</SelectLabel>
        <SelectTrigger class="fm-am-trigger">
          <SelectValue class="fm-trigger-value">
            {(state) =>
              state.placeholder
                ? "Any amenities"
                : state.labels.length > 2
                  ? `${state.labels.slice(0, 2).join(", ")} +${state.labels.length - 2}`
                  : state.label
            }
          </SelectValue>
          <CaretDownIcon size={16} weight="bold" aria-hidden />
        </SelectTrigger>
        <SelectContent class="b-pop fm-pop" sideOffset={6}>
          {amenities.map(({ value: item, label, icon: Icon }) => (
            <SelectItem key={item} value={item} class="b-item fm-option">
              <SelectItemIcon class="fm-option-icon">
                <Icon size={16} weight="fill" />
              </SelectItemIcon>
              {label}
              <SelectItemIndicator class="fm-option-check">
                <CheckIcon size={16} weight="bold" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p class="fm-am-count">
        <strong>{count}</strong> stays in Kyoto match
      </p>
    </div>
  );
}

/* 13. Save a hotel: a lone toggle */

function SaveHotel() {
  const saved = atom(false);
  return (
    <article class="fm-hotel">
      <div class="fm-hotel-top">
        <div>
          <p class="fm-hotel-name">Casa Albergaria Dona Sofia</p>
          <p class="fm-hotel-place">
            Porto, Ribeira · <StarIcon size={16} weight="fill" aria-hidden />{" "}
            4.8
          </p>
        </div>
        <Toggle
          aria-label="Save hotel"
          pressed={saved()}
          onPressedChange={(next) => saved.set(next)}
          class="fm-heart"
          render={(props, state) => (
            <button {...props}>
              <HeartIcon size={16} weight={state.pressed ? "fill" : "bold"} />
            </button>
          )}
        />
      </div>
      <div class="fm-hotel-foot">
        <p class="fm-hotel-price">
          €186<span> / night</span>
        </p>
        <p class="fm-hotel-status" role="status">
          {saved() ? "Saved to Summer in Portugal" : ""}
        </p>
      </div>
    </article>
  );
}

/* 14. Name on ticket: a native form with submit and reset */

function TicketName() {
  const status = atom("");
  return (
    <form
      class="fm-stub"
      onsubmit={(event) => {
        event.preventDefault();
        status.set("Saved");
      }}
      onreset={() => status.set("")}
    >
      <Field name="ticket-name" class="fm-field">
        <div class="fm-field-head">
          <FieldLabel class="b-label">Name on ticket</FieldLabel>
          <FieldError class="fm-error" match="valueMissing">
            Required
          </FieldError>
          <FieldError class="fm-error" match="patternMismatch">
            Letters only
          </FieldError>
        </div>
        <Input
          class="b-input fm-stub-input"
          defaultValue="AMARA J NWOSU"
          pattern="[A-Za-z ]+"
          autocomplete="name"
          spellcheck={false}
          required
          onValueChange={() => status.set("")}
        />
        <FieldDescription class="fm-stub-desc">
          Exactly as printed in your passport.
        </FieldDescription>
      </Field>
      <div class="fm-stub-actions">
        <span class="fm-stub-status" role="status">
          {status() && <CheckIcon size={14} weight="bold" aria-hidden />}
          {status()}
        </span>
        <button type="reset" class="b-btn" data-variant="ghost">
          Reset
        </button>
        <button type="submit" class="b-btn" data-variant="primary">
          Save
        </button>
      </div>
    </form>
  );
}

/* 15. Promo code: Field validation from an async check */

function Promo() {
  const code = atom("SPRING10");
  const error = atom<string | null>(null);
  const applied = atom(false);
  return (
    <form class="fm-promo" onsubmit={(event) => event.preventDefault()}>
      <Field name="promo" invalid={error() ? true : undefined} class="fm-field">
        <div class="fm-field-head">
          <FieldLabel class="b-label">Promo code</FieldLabel>
          <FieldError class="fm-error" match="valueMissing">
            Enter a code
          </FieldError>
          {error() && (
            <FieldError class="fm-error" match>
              {error()}
            </FieldError>
          )}
        </div>
        <div class="fm-promo-row">
          <InputGroup class="b-input fm-input-group fm-promo-group">
            <TicketIcon size={16} weight="fill" aria-hidden />
            <Input
              class="fm-bare-input fm-mono"
              value={code()}
              onValueChange={(value) => {
                code.set(value.toUpperCase());
                error.set(null);
                applied.set(false);
              }}
              autocomplete="off"
              spellcheck={false}
              placeholder="CODE"
              required
            />
            <InputClear aria-label="Clear code" class="fm-icon-btn">
              <XIcon size={16} weight="bold" aria-hidden />
            </InputClear>
          </InputGroup>
          <Button
            type="submit"
            class="b-btn fm-promo-btn"
            data-variant="primary"
            pendingAnnouncement="Checking code"
            onclick={(event) =>
              submitWhenValid(event, async () => {
                await wait(900);
                if (code() === "WANDER15") {
                  applied.set(true);
                } else {
                  error.set(
                    code() === "SPRING10"
                      ? "Expired Apr 30"
                      : "Not a valid code"
                  );
                }
              })
            }
          >
            {(state) => (state.pending ? <Spinner /> : "Apply")}
          </Button>
        </div>
      </Field>
      <p class="fm-promo-result" data-applied={applied() || undefined}>
        {applied() ? (
          <>
            <CheckCircleIcon size={16} weight="fill" aria-hidden /> 15% off ·
            −$63.30
          </>
        ) : (
          <>
            Try <span class="fm-mono">WANDER15</span>
          </>
        )}
      </p>
    </form>
  );
}

/* 16. Automatic check-in: a big switch in a Field */

function AutoCheckIn() {
  const on = atom(true);
  return (
    <Field class="fm-auto">
      <div class="fm-auto-text">
        <FieldLabel class="fm-auto-label">Automatic check-in</FieldLabel>
        <FieldDescription class="fm-auto-desc">
          {on()
            ? "Boarding pass lands 24 h before takeoff."
            : "You’ll check in yourself at the desk."}
        </FieldDescription>
      </div>
      <Switch
        checked={on()}
        onCheckedChange={(next) => on.set(next)}
        class="fm-big-switch"
      >
        <SwitchThumb class="fm-big-thumb">
          {on() ? (
            <CheckIcon size={16} weight="bold" aria-hidden />
          ) : (
            <XIcon size={16} weight="bold" aria-hidden />
          )}
        </SwitchThumb>
      </Switch>
    </Field>
  );
}

/* 17. Room type: a single select in a Field */

const rooms = [
  { value: "king", label: "Deluxe king", note: "City view", price: 289 },
  { value: "twin", label: "Twin garden", note: "Ground floor", price: 264 },
  { value: "suite", label: "Junior suite", note: "Soaking tub", price: 412 },
  {
    value: "loft",
    label: "Family loft",
    note: "Sold out",
    price: 455,
    disabled: true,
  },
];

function RoomType() {
  const room = atom<string | null>("king");
  const chosen = rooms.find((item) => item.value === room());
  return (
    <div class="fm-room">
      <Field name="room" class="fm-field">
        <FieldLabel class="b-label">Room type</FieldLabel>
        <Select
          items={rooms}
          value={room()}
          onValueChange={(value) => room.set(value as string | null)}
        >
          <SelectTrigger class="b-input fm-trigger fm-room-trigger">
            <SelectValue class="fm-trigger-value" />
            <span class="fm-room-price">
              {chosen ? `$${chosen.price}` : ""}
            </span>
            <CaretDownIcon size={16} weight="bold" aria-hidden />
          </SelectTrigger>
          <SelectContent class="b-pop fm-pop fm-room-pop" sideOffset={6}>
            {rooms.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                label={item.label}
                disabled={item.disabled}
                class="b-item fm-room-item"
              >
                <span class="fm-room-text">
                  {item.label}
                  <span>{item.note}</span>
                </span>
                <span class="fm-room-item-price">${item.price}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <p class="fm-room-total">
        <span>2 nights</span>
        <strong>{chosen ? `$${chosen.price * 2}` : "—"}</strong>
      </p>
    </div>
  );
}

/* 18. Bags: a compact stepper and a checkbox that price as they change */

function Bags() {
  const bags = atom<number | null>(1);
  const priority = atom(false);
  const total = (bags() ?? 0) * 35 + (priority() ? 18 : 0);
  return (
    <div class="fm-bags">
      <div class="fm-bags-row">
        <span class="fm-bags-icon">
          <SuitcaseRollingIcon size={16} weight="fill" aria-hidden />
        </span>
        <span class="fm-bags-text">
          Checked bags
          <span>23 kg each · $35</span>
        </span>
        <NumberInput
          value={bags()}
          onValueChange={(next) => bags.set(next)}
          min={0}
          max={3}
          class="fm-mini"
        >
          <NumberInputGroup class="fm-mini-group">
            <NumberInputDecrement aria-label="Remove a bag" class="fm-mini-btn">
              <MinusIcon size={16} weight="bold" />
            </NumberInputDecrement>
            <NumberInputControl
              aria-label="Checked bags"
              class="fm-mini-input"
            />
            <NumberInputIncrement aria-label="Add a bag" class="fm-mini-btn">
              <PlusIcon size={16} weight="bold" />
            </NumberInputIncrement>
          </NumberInputGroup>
        </NumberInput>
      </div>
      <label class="fm-bags-row fm-bags-check">
        <Checkbox
          checked={priority()}
          onCheckedChange={(next) => priority.set(next === true)}
          class="fm-box"
        >
          <CheckboxIndicator class="fm-box-mark">
            <CheckIcon size={16} weight="bold" />
          </CheckboxIndicator>
        </Checkbox>
        <span class="fm-bags-text">Priority boarding</span>
        <span class="fm-bags-add">+$18</span>
      </label>
      <p class="fm-bags-total">
        <span>Extras</span>
        <strong>${total}</strong>
      </p>
    </div>
  );
}

/* 19. Payment method: a required radio group in a Field */

const methods = [
  {
    value: "card",
    label: "Card ending 4417",
    detail: "Exp 08/28",
    icon: CreditCardIcon,
  },
  {
    value: "credit",
    label: "Travel credit",
    detail: "$120 left",
    icon: CoinsIcon,
  },
  { value: "bank", label: "Bank transfer", detail: "2–3 days", icon: BankIcon },
];

function PaymentMethod() {
  const done = atom(false);
  return (
    <form class="fm-pm" onsubmit={(event) => event.preventDefault()}>
      <Field name="method" class="fm-field">
        <FieldLabel class="b-label">Pay with</FieldLabel>
        <RadioGroup
          required
          onValueChange={() => done.set(false)}
          class="fm-pm-list"
        >
          {methods.map(({ value, label, detail, icon: Icon }) => (
            <label key={value} class="fm-pm-row">
              <Icon size={14} weight="fill" aria-hidden />
              <span class="fm-pm-label">{label}</span>
              <span class="fm-pm-detail">{detail}</span>
              <Radio value={value} class="fm-dot">
                <RadioIndicator class="fm-dot-in" />
              </Radio>
            </label>
          ))}
        </RadioGroup>
        <div class="fm-pm-foot">
          <FieldError class="fm-error" match="valueMissing">
            Choose how to pay
          </FieldError>
          <Button
            type="submit"
            class="b-btn fm-pm-btn"
            data-variant="primary"
            onclick={(event) =>
              submitWhenValid(event, async () => {
                await wait(900);
                done.set(true);
              })
            }
          >
            {(state) =>
              state.pending ? (
                <Spinner size={14} />
              ) : done() ? (
                <>
                  <CheckIcon size={14} weight="bold" aria-hidden /> Confirmed
                </>
              ) : (
                "Continue"
              )
            }
          </Button>
        </div>
      </Field>
    </form>
  );
}

/* 20. Preferred airlines: a multiple combobox with chips */

const airlines = [
  { value: "aer-lingus", label: "Aer Lingus" },
  { value: "air-nz", label: "Air New Zealand" },
  { value: "alaska", label: "Alaska Airlines" },
  { value: "emirates", label: "Emirates" },
  { value: "finnair", label: "Finnair" },
  { value: "klm", label: "KLM" },
  { value: "qantas", label: "Qantas" },
  { value: "singapore", label: "Singapore Airlines" },
  { value: "turkish", label: "Turkish Airlines" },
];
const airlineLabel = (value: string) =>
  airlines.find((item) => item.value === value)?.label ?? value;

function Airlines() {
  const value = atom<string[]>(["finnair", "qantas"]);
  return (
    <div class="fm-air">
      <Combobox
        multiple
        value={value()}
        onValueChange={(next) => value.set(next as string[])}
        itemToLabel={airlineLabel}
        maxSelected={4}
      >
        <div class="fm-field-head">
          <ComboboxLabel class="b-label">Preferred airlines</ComboboxLabel>
          <span class="fm-air-count">{value().length} of 4</span>
        </div>
        <ComboboxChips class="b-input fm-chips">
          <ComboboxValue>
            {(state) =>
              (state.value as string[]).map((item, index) => (
                <ComboboxChip key={item} value={item} class="fm-air-chip">
                  {state.labels[index]}
                  <ComboboxChipRemove
                    aria-label={`Remove ${state.labels[index]}`}
                    class="fm-air-remove"
                  >
                    <XIcon size={14} weight="bold" aria-hidden />
                  </ComboboxChipRemove>
                </ComboboxChip>
              ))
            }
          </ComboboxValue>
          <ComboboxInput
            class="fm-chips-input"
            placeholder={value().length >= 4 ? "" : "Add an airline"}
          />
        </ComboboxChips>
        <ComboboxContent class="b-pop fm-pop" sideOffset={6}>
          <ComboboxEmpty class="fm-empty">
            No airline by that name.
          </ComboboxEmpty>
          <ComboboxList class="fm-list">
            {airlines.map((airline) => (
              <ComboboxItem
                key={airline.value}
                value={airline.value}
                label={airline.label}
                class="b-item fm-option"
              >
                <ComboboxItemText class="fm-match" />
                <ComboboxItemIndicator class="fm-option-check">
                  <CheckIcon size={14} weight="bold" aria-hidden />
                </ComboboxItemIndicator>
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <p class="fm-air-note">Their fares show first in results.</p>
    </div>
  );
}

export const tiles: Tile[] = [
  {
    id: "forms-checkout",
    title: "Pay for the trip.",
    blurb: "Every field checks itself before you pay.",
    size: "large",
    Demo: Checkout,
  },
  {
    id: "forms-cabin",
    title: "Choose your cabin.",
    blurb: "Whole cards select, arrows included.",
    Demo: Cabin,
  },
  {
    id: "forms-verify",
    title: "Prove it’s you.",
    blurb: "Paste or type; it checks itself.",
    tone: "sky",
    Demo: Verify,
  },
  {
    id: "forms-flight-search",
    title: "Plan the route.",
    blurb: "Type a city or a code to find airports.",
    size: "wide",
    tone: "paper",
    Demo: FlightSearch,
  },
  {
    id: "forms-alerts",
    title: "Choose your alerts.",
    blurb: "One parent box checks its whole group.",
    size: "tall",
    Demo: Alerts,
  },
  {
    id: "forms-new-password",
    title: "Make it strong.",
    blurb: "Rules tick off as you type.",
    tone: "paper",
    Demo: NewPassword,
  },
  {
    id: "forms-nights",
    title: "Stay a little longer.",
    blurb: "A stepper that clamps to your stay.",
    tone: "butter",
    Demo: Nights,
  },
  {
    id: "forms-fare-range",
    title: "Set a price window.",
    blurb: "Two thumbs frame the fares you want.",
    tone: "ink",
    Demo: FareRange,
  },
  {
    id: "forms-seat-map",
    title: "Pick a seat.",
    blurb: "Arrow through the cabin, press to choose.",
    size: "wide",
    Demo: SeatMap,
  },
  {
    id: "forms-requests",
    title: "Note for the hotel.",
    blurb: "Grows with your text and counts it.",
    Demo: Requests,
  },
  {
    id: "forms-passport",
    title: "Add your passport.",
    blurb: "Drop a scan or browse for one.",
    Demo: Passport,
  },
  {
    id: "forms-amenities",
    title: "Must-haves only.",
    blurb: "Pick several; the trigger sums them up.",
    tone: "sage",
    Demo: Amenities,
  },
  {
    id: "forms-save-hotel",
    title: "Save it for later.",
    blurb: "A pressed state that stays put.",
    tone: "paper",
    Demo: SaveHotel,
  },
  {
    id: "forms-ticket-name",
    title: "Match your passport.",
    blurb: "Reset brings back the saved name.",
    Demo: TicketName,
  },
  {
    id: "forms-promo",
    title: "Apply a promo code.",
    blurb: "Bad codes explain themselves inline.",
    tone: "blueprint",
    Demo: Promo,
  },
  {
    id: "forms-auto-check-in",
    title: "Check in on time.",
    blurb: "Flip it by tap, label or Space.",
    tone: "signal",
    Demo: AutoCheckIn,
  },
  {
    id: "forms-room-type",
    title: "Choose a room.",
    blurb: "Prices ride along in the list.",
    tone: "paper",
    Demo: RoomType,
  },
  {
    id: "forms-bags",
    title: "Add checked bags.",
    blurb: "Extras price themselves as you count.",
    Demo: Bags,
  },
  {
    id: "forms-payment-method",
    title: "Pick how to pay.",
    blurb: "Skipping a required choice gets flagged.",
    tone: "paper",
    Demo: PaymentMethod,
  },
  {
    id: "forms-airlines",
    title: "Fly who you like.",
    blurb: "Type to add airlines as chips.",
    Demo: Airlines,
  },
];
