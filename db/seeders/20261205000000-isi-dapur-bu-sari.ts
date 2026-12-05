import type { QueryInterface } from "sequelize";
import { jalankanDemo } from "../demo/simpan-demo";
import { siapkanModel } from "../models";

export async function up({ sequelize }: QueryInterface) {
  await jalankanDemo(sequelize, siapkanModel(sequelize), "seed");
}

export async function down({ sequelize }: QueryInterface) {
  await jalankanDemo(sequelize, siapkanModel(sequelize), "undo");
}
