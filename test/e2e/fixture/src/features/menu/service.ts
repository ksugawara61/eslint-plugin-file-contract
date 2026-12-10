import { useState } from "react";
import useSWR from "swr";

export type Params = { close: () => void; onSelect: (id: string) => void };

export const useService = (params: Params) => {
  const [open, setOpen] = useState(false);
  useSWR("/menu");
  return { open, params, setOpen };
};
