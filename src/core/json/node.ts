// SPDX-License-Identifier: GPL-3.0-or-later
// A parsed JSON value with the position of its first character (SPEC 4.8).

interface Position { line: number; column: number }

export interface JsonObject extends Position { type: 'object'; members: JsonMember[] }
export interface JsonArray extends Position { type: 'array'; items: JsonNode[] }
export interface JsonString extends Position { type: 'string'; value: string }
export interface JsonInt extends Position { type: 'int'; value: number }
export interface JsonBool extends Position { type: 'bool'; value: boolean }

export type JsonNode = JsonObject | JsonArray | JsonString | JsonInt | JsonBool

/** A key with its value; the position is that of the key. Keys never become properties of an object. */
export interface JsonMember extends Position { name: string; value: JsonNode }

/** Searches, because a map per object would take most of the memory of a 5 MB file full of small objects. */
export function member(object: JsonObject, name: string): JsonNode | undefined {
  return object.members.find((entry) => entry.name === name)?.value
}
