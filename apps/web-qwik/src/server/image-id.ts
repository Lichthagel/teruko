export const parseImageId = (value: string | undefined) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647
    ? id
    : undefined;
};
