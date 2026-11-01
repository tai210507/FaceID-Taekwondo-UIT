/** Vietnamese without tone marks, so "nguyen" finds "Nguyễn". */
export const fold = (s: string) =>
  s.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
