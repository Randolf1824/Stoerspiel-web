// SPDX-License-Identifier: GPL-3.0-or-later
// The id rule of SPEC 4.1 (valid ids are also safe as file names, SPEC 4.9) and the uuid of SPEC 5.3.

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export const MAX_ID_LENGTH = 64

export function isValidId(id: string): boolean {
  return id.length <= MAX_ID_LENGTH && ID.test(id)
}

/** UUID version 4 in lower case. */
export function isValidUuid(uuid: string): boolean {
  return UUID.test(uuid)
}
