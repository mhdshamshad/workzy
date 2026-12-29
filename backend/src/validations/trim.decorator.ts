import { Transform } from "class-transformer";

export function Trim(): PropertyDecorator {
  return Transform(({ value }) => (typeof value === "string" ? value.trim() : value), {
    toClassOnly: true,
  });
}

export function TrimLowerCase(): PropertyDecorator {
  return Transform(
    ({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value),
    { toClassOnly: true }
  );
}
