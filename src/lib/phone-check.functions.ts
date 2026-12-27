import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { placePhone } from "./phone-e164";

/** Can we tell the country of this number? The visitor's country is only known on the server. */
export const checkPhone = createServerFn({ method: "POST" })
  .validator((data) =>
    z.object({ phone: z.string().max(50), language: z.string().max(10) }).parse(data),
  )
  .handler(async ({ data }) => {
    const country = getRequest()?.headers.get("cf-ipcountry");
    return { sure: placePhone(data.phone, { country, language: data.language }).sure };
  });
