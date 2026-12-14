import { useWatch, type FieldErrors, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { customersApi } from "@/api/services";
import { CrudFormModal } from "@/components/crud/CrudFormModal";
import { Input, Select, Textarea } from "@/components/ui/Field";
import type { SelectOption } from "@/components/ui/SearchableSelect";
import { useAuth } from "@/context/AuthContext";
import { queryKeys } from "@/hooks/queries";
import {
  mobileRule,
  optionalDigits,
  optionalPasswordRule,
  optionalText,
  PASSWORD_HINT,
  requiredText,
} from "@/lib/validation";
import type { CustomerRecord } from "@/types";
import { ActiveSwitchRow } from "../base/shared";

export const CUSTOMER_TYPE_OPTIONS: SelectOption[] = [
  { value: "REAL", label: "حقیقی" },
  { value: "LEGAL", label: "حقوقی" },
];

const schema = z
  .object({
    type: z.enum(["REAL", "LEGAL"]),
    name: requiredText("نام مشتری", 150),
    nationalId: optionalDigits("کد ملی / شناسه ملی", 10, 11),
    economicCode: optionalDigits("کد اقتصادی", 10, 14),
    postalCode: optionalDigits("کد پستی", 10, 10),
    phone: mobileRule,
    address: optionalText(300),
    notes: optionalText(500),
    isActive: z.boolean(),
    password: optionalPasswordRule,
  })
  .refine(
    (v) =>
      v.nationalId === "" ||
      v.nationalId.length === (v.type === "REAL" ? 10 : 11),
    {
      path: ["nationalId"],
      message: "کد ملی شخص حقیقی ۱۰ رقم و شناسه ملی شخص حقوقی ۱۱ رقم است",
    },
  );
type FormValues = z.infer<typeof schema>;

type FieldsForm = Pick<UseFormReturn<FormValues>, "register" | "control"> & {
  errors: FieldErrors<FormValues>;
};

function CustomerFields({ register, control, errors, askPassword }: FieldsForm & { askPassword: boolean }) {
  const type = useWatch({ control, name: "type" });
  const legal = type === "LEGAL";
  const ltr = { dir: "ltr" as const, className: "text-start" };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="نوع مشتری"
          required
          error={errors.type?.message}
          {...register("type")}
        >
          {CUSTOMER_TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Input
          label={legal ? "نام شرکت" : "نام و نام خانوادگی"}
          required
          error={errors.name?.message}
          {...register("name")}
        />
        <Input
          label={legal ? "شناسه ملی (۱۱ رقم)" : "کد ملی (۱۰ رقم)"}
          inputMode="numeric"
          error={errors.nationalId?.message}
          {...ltr}
          {...register("nationalId")}
        />
        <Input
          label="شماره موبایل"
          required
          inputMode="tel"
          placeholder="09123456789"
          hint="پیامک‌های وضعیت سفارش به این شماره ارسال می‌شود"
          error={errors.phone?.message}
          {...ltr}
          {...register("phone")}
        />
        <Input
          label="کد اقتصادی"
          inputMode="numeric"
          error={errors.economicCode?.message}
          {...ltr}
          {...register("economicCode")}
        />
        <Input
          label="کد پستی"
          inputMode="numeric"
          error={errors.postalCode?.message}
          {...ltr}
          {...register("postalCode")}
        />
      </div>
      <Textarea
        label="نشانی"
        rows={2}
        error={errors.address?.message}
        {...register("address")}
      />
      <Textarea
        label="توضیحات"
        rows={2}
        error={errors.notes?.message}
        {...register("notes")}
      />
      <ActiveSwitchRow control={control} name="isActive" />
      {askPassword && (
        <Input
          label="رمز عبور پنل خریدار (اختیاری)"
          type="password"
          autoComplete="new-password"
          hint={`${PASSWORD_HINT}. نام کاربری همان شماره موبایل است؛ اگر خالی بماند، مشتری با «فراموشی رمز عبور» در صفحه ورود (کد پیامکی) رمز خود را تعیین می‌کند`}
          error={errors.password?.message}
          {...ltr}
          {...register("password")}
        />
      )}
    </>
  );
}

/** Create / edit dialog of a customer; shared by the customers page and the new-order wizard. */
export function CustomerForm(props: {
  open: boolean;
  record: CustomerRecord | null;
  onClose: () => void;
  /** Called with the saved customer after a successful save. */
  onSaved?: (customer: CustomerRecord) => void;
}) {
  const { onSaved, ...modalProps } = props;
  const { can } = useAuth();
  const askPassword = props.record === null && can("customers.account");
  return (
    <CrudFormModal<FormValues, CustomerRecord>
      {...modalProps}
      entity="مشتری"
      size="lg"
      schema={schema}
      getValues={(c) => ({
        type: c?.type ?? "REAL",
        name: c?.name ?? "",
        nationalId: c?.nationalId ?? "",
        economicCode: c?.economicCode ?? "",
        postalCode: c?.postalCode ?? "",
        phone: c?.phone ?? "",
        address: c?.address ?? "",
        notes: c?.notes ?? "",
        isActive: c?.isActive ?? true,
        password: "",
      })}
      save={(v, c) => {
        const body = {
          type: v.type,
          name: v.name,
          nationalId: v.nationalId || null,
          economicCode: v.economicCode || null,
          postalCode: v.postalCode || null,
          phone: v.phone,
          address: v.address || null,
          notes: v.notes || null,
          isActive: v.isActive,
          ...(!c && v.password ? { password: v.password } : {}),
        };
        return c ? customersApi.update(c.id, body) : customersApi.create(body);
      }}
      onSaved={(saved) => onSaved?.(saved as CustomerRecord)}
      invalidate={[queryKeys.customers]}
    >
      {({ register, control, formState: { errors } }) => (
        <CustomerFields register={register} control={control} errors={errors} askPassword={askPassword} />
      )}
    </CrudFormModal>
  );
}
