import { useState } from "react";
import { Briefcase, KeyRound, Receipt } from "lucide-react";
import { customersApi } from "@/api/services";
import { CrudPage } from "@/components/crud/CrudPage";
import type { Column } from "@/components/table/DataTable";
import { Badge } from "@/components/ui/Feedback";
import { IconButton } from "@/components/ui/IconButton";
import { useAuth } from "@/context/AuthContext";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { queryKeys } from "@/hooks/queries";
import type { CustomerRecord, CustomerType } from "@/types";
import { StatusBadge } from "../base/shared";
import { CUSTOMER_TYPE_OPTIONS as TYPE_OPTIONS, CustomerForm } from "./CustomerForm";
import { CustomerAccountModal, CustomerLedgerModal } from "./CustomerModals";

const TYPE_LABEL: Record<CustomerType, string> = {
  REAL: "حقیقی",
  LEGAL: "حقوقی",
};

const columns: Column<CustomerRecord>[] = [
  {
    key: "name",
    header: "نام مشتری",
    primary: true,
    value: (c) => c.name,
    cell: (c) => <span className="font-bold text-fg">{c.name}</span>,
  },
  {
    key: "type",
    header: "نوع",
    value: (c) => TYPE_LABEL[c.type],
    cell: (c) => (
      <Badge tone={c.type === "LEGAL" ? "info" : "primary"}>
        {TYPE_LABEL[c.type]}
      </Badge>
    ),
  },
  {
    key: "nationalId",
    header: "کد ملی / شناسه ملی",
    value: (c) => c.nationalId,
    cell: (c) =>
      c.nationalId ? (
        <span dir="ltr">{c.nationalId}</span>
      ) : (
        <span className="text-muted">—</span>
      ),
  },
  {
    key: "phone",
    header: "موبایل",
    value: (c) => c.phone,
    cell: (c) => <span dir="ltr">{c.phone}</span>,
  },
  {
    key: "hasAccount",
    header: "حساب کاربری",
    sortable: false,
    value: (c) => (c.hasAccount ? "دارد" : "ندارد"),
    cell: (c) => (
      <Badge tone={c.hasAccount ? "success" : "neutral"}>
        {c.hasAccount ? "دارد" : "ندارد"}
      </Badge>
    ),
  },
  {
    key: "isActive",
    header: "وضعیت",
    value: (c) => (c.isActive ? "فعال" : "غیرفعال"),
    cell: (c) => <StatusBadge active={c.isActive} />,
  },
];

export default function CustomersPage() {
  const { can } = useAuth();
  const [typeFilter, setTypeFilter] = useState("");
  const [accountFor, setAccountFor] = useState<CustomerRecord | null>(null);
  const [ledgerFor, setLedgerFor] = useState<CustomerRecord | null>(null);

  return (
    <>
      <CrudPage<CustomerRecord>
        icon={Briefcase}
        title="مشتریان"
        description="مدیریت خریداران حقیقی و حقوقی؛ شماره موبایل مشتری برای ارسال پیامک وضعیت سفارش استفاده می‌شود"
        entity="مشتری"
        permission="customers"
        columns={columns}
        queryKey={queryKeys.customers}
        fetcher={(params) =>
          customersApi.page({ ...params, type: typeFilter || undefined })
        }
        filters={{ typeFilter }}
        remove={customersApi.remove}
        emptyTitle="مشتری یافت نشد"
        activeFilterCount={typeFilter ? 1 : 0}
        onClearFilters={() => setTypeFilter("")}
        filterPanel={
          <SearchableSelect
            label="نوع مشتری"
            size="compact"
            options={TYPE_OPTIONS}
            value={typeFilter}
            onChange={setTypeFilter}
            allLabel="همه مشتریان"
            searchPlaceholder="جستجو..."
          />
        }
        extraRowActions={(row) => (
          <>
            {can("customers.ledger") && (
              <IconButton
                label="حساب بدهکاری / بستانکاری"
                onClick={() => setLedgerFor(row)}
              >
                <Receipt className="size-[18px]" />
              </IconButton>
            )}
            {can("customers.account") && (
              <IconButton
                label={
                  row.hasAccount
                    ? "تغییر رمز پنل خریدار"
                    : "ایجاد حساب پنل خریدار"
                }
                onClick={() => setAccountFor(row)}
              >
                <KeyRound className="size-[18px]" />
              </IconButton>
            )}
          </>
        )}
        renderForm={(props) => <CustomerForm {...props} />}
      />
      <CustomerAccountModal
        open={Boolean(accountFor)}
        customer={accountFor}
        onClose={() => setAccountFor(null)}
      />
      <CustomerLedgerModal
        open={Boolean(ledgerFor)}
        customer={ledgerFor}
        onClose={() => setLedgerFor(null)}
      />
    </>
  );
}
