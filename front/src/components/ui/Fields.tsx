import { useFormContext } from "react-hook-form";
import { labels, regions } from "../../services/forms";
import { Input, Select } from "./index";
export function Fields({
  names,
  newPassword = false,
}: {
  names: readonly (keyof typeof labels)[];
  newPassword?: boolean;
}) {
  const {
    register,
    formState: { errors },
  } = useFormContext();
  return (
    <div className="fields">
      {names.map((name) => {
        const [label, autoComplete, type] = labels[name];
        const message = errors[name]?.message;
        const props = {
          ...register(name),
          id: name,
          autoComplete:
            newPassword && name === "password" ? "new-password" : autoComplete,
          "aria-invalid": !!message,
          "aria-describedby": message ? name + "-error" : undefined,
          "aria-required": name !== "instructions",
        };
        return (
          <div
            key={name}
            className={
              ["email", "phone", "street", "instructions", "password"].includes(
                name,
              )
                ? "wide"
                : ""
            }
          >
            <label htmlFor={name}>
              {newPassword && name === "password"
                ? "Nouveau mot de passe"
                : label}
            </label>
            {name === "governorate" ? (
              <Select {...props}>
                <option value="">Sélectionner</option>
                {regions.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            ) : name === "instructions" ? (
              <textarea className="field" {...props} rows={2} />
            ) : (
              <Input
                {...props}
                type={type}
                inputMode={name === "postalCode" ? "numeric" : undefined}
                placeholder={name === "phone" ? "+216 00 000 000" : undefined}
              />
            )}
            {message && (
              <p className="issue" id={name + "-error"}>
                {String(message)}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
