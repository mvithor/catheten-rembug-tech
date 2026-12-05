import {
  Op,
  literal,
  type Attributes,
  type CountOptions,
  type CreationAttributes,
  type FindOptions,
  type IncludeOptions,
  type Model,
  type ModelStatic,
  type Transactionable,
  type UpdateOptions,
  type WhereOptions,
} from "sequelize";
import { type ModelDb } from "../../db/models";
import { getDb } from "./koneksi";

type RelasiAkun = Pick<IncludeOptions, "where" | "attributes" | "required"> & {
  association: string;
  include?: RelasiAkun[];
};

type OpsiBaca<A> = Omit<FindOptions<A>, "include"> & { include?: RelasiAkun[] };
type OpsiHitung<A> = Omit<CountOptions<A>, "include" | "group"> & { include?: RelasiAkun[] };
type OpsiTulis<A> = Transactionable & { where?: WhereOptions<A> };
type OpsiUpdate<A> = OpsiTulis<A> & Pick<UpdateOptions<A>, "silent">;
type DataBaru<M extends Model> = Omit<CreationAttributes<M>, "accountId">;
export const polaNomorWa = /^62[0-9]{1,18}$/;

function filterAkun<A>(kunci: "accountId" | "id", accountId: string, where?: WhereOptions<A>): WhereOptions<A> {
  const akun = { [kunci]: accountId } as WhereOptions<A>;
  return where === undefined ? akun : { [Op.and]: [akun, where] };
}

function relasiDenganAkun(
  model: ModelStatic<Model>,
  accountId: string,
  daftar: RelasiAkun[],
): IncludeOptions[] {
  return daftar.map(({ association, include, where, required, attributes }) => {
    const relasi = model.associations[association];
    if (!relasi) throw new Error(`Asosiasi database tidak dikenal: ${association}`);
    const kunci = relasi.target.name === "Account" ? "id" : "accountId";
    return {
      association: relasi,
      where: filterAkun(kunci, accountId, where),
      required: required ?? (where !== undefined),
      attributes,
      ...(include ? { include: relasiDenganAkun(relasi.target, accountId, include) } : {}),
    };
  });
}

function tanpaKepemilikan<T extends object>(data: T, hapusId: boolean) {
  const salinan = { ...data } as T & { id?: string; accountId?: string; account_id?: string };
  delete salinan.accountId;
  delete salinan.account_id;
  if (hapusId) delete salinan.id;
  return salinan;
}

export function tabelAkun<M extends Model>(model: ModelStatic<M>, accountId: string, kunci: "accountId" | "id" = "accountId") {
  if (typeof accountId !== "string" || !accountId.trim()) throw new Error("accountId wajib diisi.");

  function opsiBaca<Opsi extends { where?: WhereOptions<Attributes<M>>; include?: RelasiAkun[] }>(opsi?: Opsi) {
    const { where, include, ...lain } = opsi ?? {};
    return {
      ...lain,
      where: filterAkun(kunci, accountId, where),
      ...(include ? { include: relasiDenganAkun(model, accountId, include) } : {}),
    };
  }

  function dataBaru(data: DataBaru<M>) {
    return { ...tanpaKepemilikan(data, false), [kunci]: accountId } as CreationAttributes<M>;
  }

  function opsiTulis({ where, transaction }: OpsiTulis<Attributes<M>>) {
    return {
      where: filterAkun(kunci, accountId, where),
      ...(transaction !== undefined ? { transaction } : {}),
    };
  }

  return {
    findOne: (opsi?: OpsiBaca<Attributes<M>>) => model.findOne(opsiBaca(opsi)),
    findAll: (opsi?: OpsiBaca<Attributes<M>>) => model.findAll(opsiBaca(opsi)),
    count: (opsi?: OpsiHitung<Attributes<M>>) => model.count(opsiBaca(opsi)),
    create: (data: DataBaru<M>, opsi?: Transactionable) => model.create(dataBaru(data), opsi && { transaction: opsi.transaction }),
    bulkCreate: (data: DataBaru<M>[], opsi?: Transactionable) => model.bulkCreate(data.map(dataBaru), opsi && { transaction: opsi.transaction }),
    update: (data: Partial<Attributes<M>>, { silent, ...opsi }: OpsiUpdate<Attributes<M>>) => model.update(tanpaKepemilikan(data, true), {
      ...opsiTulis(opsi), ...(silent !== undefined ? { silent } : {}),
    }),
    destroy: (opsi: OpsiTulis<Attributes<M>>) => model.destroy(opsiTulis(opsi)),
  };
}

export function kueriAkun(accountId: string, model: ModelDb = getDb().model) {
  return {
    akun: tabelAkun(model.Account, accountId, "id"),
    menu: tabelAkun(model.MenuItem, accountId),
    pelanggan: tabelAkun(model.Customer, accountId),
    pesanMasuk: tabelAkun(model.InboxMessage, accountId),
    draf: tabelAkun(model.Draft, accountId),
    pesanan: tabelAkun(model.Order, accountId),
    itemPesanan: tabelAkun(model.OrderItem, accountId),
    riwayatPesanan: tabelAkun(model.OrderEvent, accountId),
    pembayaran: tabelAkun(model.Payment, accountId),
    token: tabelAkun(model.LoginToken, accountId),
    panggilanAi: tabelAkun(model.AiCall, accountId),
    nomor: tabelAkun(model.AccountNumber, accountId),
  };
}

// Nomor unik terdaftar dicari sebelum accountId diketahui: nomor utama di accounts atau
// nomor tambahan di account_numbers, dalam satu kueri.
export function cariAkunDenganNomor(
  nomorWa: string,
  model: ModelDb = getDb().model,
  opsi: Pick<FindOptions, "transaction" | "lock"> = {},
) {
  if (typeof nomorWa !== "string" || !polaNomorWa.test(nomorWa)) return Promise.resolve(null);
  const nomor = model.Account.sequelize!.escape(nomorWa);
  return model.Account.findOne({
    ...opsi,
    where: {
      [Op.or]: [
        { nomorWa },
        { id: { [Op.in]: literal(`(SELECT "account_id" FROM "public"."account_numbers" WHERE "nomor_wa" = ${nomor})`) } },
      ],
    },
  });
}
