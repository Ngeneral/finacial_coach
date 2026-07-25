import { Configuration, PlaidApi, PlaidEnvironments, Products, CountryCode } from "plaid";
import type {
  PlaidAccountSummary,
  PlaidAdapter,
  PlaidIdentity,
  PlaidLiability,
  PlaidTransaction,
} from "./PlaidAdapter.interface.js";

/**
 * Thin wrapper around the real Plaid SDK, defaulting to the sandbox
 * environment. Requires PLAID_CLIENT_ID / PLAID_SECRET to be configured —
 * see server/.env.example. Behind the same PlaidAdapter interface as the
 * mock so callers never branch on which one is active.
 */
export class PlaidSandboxAdapter implements PlaidAdapter {
  private client: PlaidApi;

  constructor(clientId: string, secret: string, env: keyof typeof PlaidEnvironments = "sandbox") {
    const configuration = new Configuration({
      basePath: PlaidEnvironments[env],
      baseOptions: {
        headers: {
          "PLAID-CLIENT-ID": clientId,
          "PLAID-SECRET": secret,
        },
      },
    });
    this.client = new PlaidApi(configuration);
  }

  async createLinkToken(userId: string): Promise<{ linkToken: string }> {
    const res = await this.client.linkTokenCreate({
      user: { client_user_id: userId },
      client_name: "Financial Life Coach",
      products: [Products.Transactions, Products.Auth, Products.Liabilities, Products.Identity],
      country_codes: [CountryCode.Us],
      language: "en",
    });
    return { linkToken: res.data.link_token };
  }

  async exchangePublicToken(publicToken: string): Promise<{ accessToken: string; itemId: string }> {
    const res = await this.client.itemPublicTokenExchange({ public_token: publicToken });
    return { accessToken: res.data.access_token, itemId: res.data.item_id };
  }

  async getAccounts(accessToken: string): Promise<PlaidAccountSummary[]> {
    const res = await this.client.accountsGet({ access_token: accessToken });
    return res.data.accounts.map((a) => ({
      accountId: a.account_id,
      name: a.name,
      mask: a.mask ?? "",
      type: a.type as PlaidAccountSummary["type"],
      subtype: a.subtype ?? "",
      currentBalance: a.balances.current ?? 0,
      availableBalance: a.balances.available ?? undefined,
    }));
  }

  async getTransactions(
    accessToken: string,
    opts: { startDate: string; endDate: string }
  ): Promise<PlaidTransaction[]> {
    const res = await this.client.transactionsGet({
      access_token: accessToken,
      start_date: opts.startDate,
      end_date: opts.endDate,
    });
    return res.data.transactions.map((t) => ({
      id: t.transaction_id,
      accountId: t.account_id,
      amount: t.amount,
      date: t.date,
      merchantName: t.merchant_name ?? t.name,
      category: t.category ?? [],
      pending: t.pending,
    }));
  }

  async getLiabilities(accessToken: string): Promise<PlaidLiability[]> {
    const res = await this.client.liabilitiesGet({ access_token: accessToken });
    const out: PlaidLiability[] = [];
    for (const c of res.data.liabilities?.credit ?? []) {
      out.push({
        accountId: c.account_id ?? "",
        aprPercent: c.aprs?.[0]?.apr_percentage ?? 0,
        minimumPaymentAmount: c.minimum_payment_amount ?? 0,
        lastPaymentAmount: c.last_payment_amount ?? undefined,
        nextPaymentDueDate: c.next_payment_due_date ?? undefined,
      });
    }
    for (const l of res.data.liabilities?.student ?? []) {
      out.push({
        accountId: l.account_id ?? "",
        aprPercent: l.interest_rate_percentage ?? 0,
        minimumPaymentAmount: l.minimum_payment_amount ?? 0,
        lastPaymentAmount: l.last_payment_amount ?? undefined,
        nextPaymentDueDate: l.next_payment_due_date ?? undefined,
        originationPrincipalAmount: l.origination_principal_amount ?? undefined,
      });
    }
    return out;
  }

  async getIdentity(accessToken: string): Promise<PlaidIdentity> {
    const res = await this.client.identityGet({ access_token: accessToken });
    const owner = res.data.accounts[0]?.owners?.[0];
    return {
      legalName: owner?.names?.[0] ?? "",
      emails: owner?.emails?.map((e) => e.data) ?? [],
    };
  }
}
