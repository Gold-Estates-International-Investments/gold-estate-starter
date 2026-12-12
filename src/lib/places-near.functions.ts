/**
 * Places near a home or town (db/pms/096 places_near): hotels, restaurants and things to visit
 * from OpenStreetMap and our own partner pages. Public facts only.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rpc } from "./listings.server";

export interface NearPlace {
  name: string;
  place_type: string | null;
  kind: string;
  url: string;
  town: string | null;
  km: number;
  slug: string | null;
}

export const getPlacesNear = createServerFn({ method: "GET" })
  .validator((d: { lat: number; lng: number }) =>
    z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(d),
  )
  .handler(async ({ data }) => {
    try {
      return await rpc<NearPlace[]>("places_near", {
        _lat: Math.round(data.lat * 1000) / 1000,
        _lng: Math.round(data.lng * 1000) / 1000,
        _km: 8,
        _limit: 6,
      });
    } catch {
      return [] as NearPlace[];
    }
  });
