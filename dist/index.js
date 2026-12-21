/*!
 * Third-party notices bundled in this artifact:
 * yaml@2.9.1 (ISC License)
 *
 * Copyright Eemeli Aro <eemeli@gmail.com>
 *
 * Permission to use, copy, modify, and/or distribute this software for any purpose
 * with or without fee is hereby granted, provided that the above copyright notice
 * and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
 * FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
 * OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
 * TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 * THIS SOFTWARE.
 */
import { createRequire as __lockdiffCreateRequire } from "node:module";
const require = __lockdiffCreateRequire(import.meta.url);

var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/yaml/dist/nodes/identity.js
var require_identity = __commonJS({
  "node_modules/yaml/dist/nodes/identity.js"(exports) {
    "use strict";
    var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
    var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
    var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
    var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
    var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
    var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
    var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
    var isAlias2 = /* @__PURE__ */ __name((node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS, "isAlias");
    var isDocument = /* @__PURE__ */ __name((node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC, "isDocument");
    var isMap2 = /* @__PURE__ */ __name((node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP, "isMap");
    var isPair = /* @__PURE__ */ __name((node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR, "isPair");
    var isScalar2 = /* @__PURE__ */ __name((node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR, "isScalar");
    var isSeq2 = /* @__PURE__ */ __name((node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ, "isSeq");
    function isCollection(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case MAP:
          case SEQ:
            return true;
        }
      return false;
    }
    __name(isCollection, "isCollection");
    function isNode(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case ALIAS:
          case MAP:
          case SCALAR:
          case SEQ:
            return true;
        }
      return false;
    }
    __name(isNode, "isNode");
    var hasAnchor = /* @__PURE__ */ __name((node) => (isScalar2(node) || isCollection(node)) && !!node.anchor, "hasAnchor");
    exports.ALIAS = ALIAS;
    exports.DOC = DOC;
    exports.MAP = MAP;
    exports.NODE_TYPE = NODE_TYPE;
    exports.PAIR = PAIR;
    exports.SCALAR = SCALAR;
    exports.SEQ = SEQ;
    exports.hasAnchor = hasAnchor;
    exports.isAlias = isAlias2;
    exports.isCollection = isCollection;
    exports.isDocument = isDocument;
    exports.isMap = isMap2;
    exports.isNode = isNode;
    exports.isPair = isPair;
    exports.isScalar = isScalar2;
    exports.isSeq = isSeq2;
  }
});

// node_modules/yaml/dist/visit.js
var require_visit = __commonJS({
  "node_modules/yaml/dist/visit.js"(exports) {
    "use strict";
    var identity = require_identity();
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove node");
    function visit(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        visit_(null, node, visitor_, Object.freeze([]));
    }
    __name(visit, "visit");
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    function visit_(key, node, visitor, path3) {
      const ctrl = callVisitor(key, node, visitor, path3);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path3, ctrl);
        return visit_(key, ctrl, visitor, path3);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path3 = Object.freeze(path3.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = visit_(i, node.items[i], visitor, path3);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path3 = Object.freeze(path3.concat(node));
          const ck = visit_("key", node.key, visitor, path3);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = visit_("value", node.value, visitor, path3);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    __name(visit_, "visit_");
    async function visitAsync(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        await visitAsync_(null, node, visitor_, Object.freeze([]));
    }
    __name(visitAsync, "visitAsync");
    visitAsync.BREAK = BREAK;
    visitAsync.SKIP = SKIP;
    visitAsync.REMOVE = REMOVE;
    async function visitAsync_(key, node, visitor, path3) {
      const ctrl = await callVisitor(key, node, visitor, path3);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path3, ctrl);
        return visitAsync_(key, ctrl, visitor, path3);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path3 = Object.freeze(path3.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = await visitAsync_(i, node.items[i], visitor, path3);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path3 = Object.freeze(path3.concat(node));
          const ck = await visitAsync_("key", node.key, visitor, path3);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = await visitAsync_("value", node.value, visitor, path3);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    __name(visitAsync_, "visitAsync_");
    function initVisitor(visitor) {
      if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
        return Object.assign({
          Alias: visitor.Node,
          Map: visitor.Node,
          Scalar: visitor.Node,
          Seq: visitor.Node
        }, visitor.Value && {
          Map: visitor.Value,
          Scalar: visitor.Value,
          Seq: visitor.Value
        }, visitor.Collection && {
          Map: visitor.Collection,
          Seq: visitor.Collection
        }, visitor);
      }
      return visitor;
    }
    __name(initVisitor, "initVisitor");
    function callVisitor(key, node, visitor, path3) {
      if (typeof visitor === "function")
        return visitor(key, node, path3);
      if (identity.isMap(node))
        return visitor.Map?.(key, node, path3);
      if (identity.isSeq(node))
        return visitor.Seq?.(key, node, path3);
      if (identity.isPair(node))
        return visitor.Pair?.(key, node, path3);
      if (identity.isScalar(node))
        return visitor.Scalar?.(key, node, path3);
      if (identity.isAlias(node))
        return visitor.Alias?.(key, node, path3);
      return void 0;
    }
    __name(callVisitor, "callVisitor");
    function replaceNode(key, path3, node) {
      const parent = path3[path3.length - 1];
      if (identity.isCollection(parent)) {
        parent.items[key] = node;
      } else if (identity.isPair(parent)) {
        if (key === "key")
          parent.key = node;
        else
          parent.value = node;
      } else if (identity.isDocument(parent)) {
        parent.contents = node;
      } else {
        const pt = identity.isAlias(parent) ? "alias" : "scalar";
        throw new Error(`Cannot replace node with ${pt} parent`);
      }
    }
    __name(replaceNode, "replaceNode");
    exports.visit = visit;
    exports.visitAsync = visitAsync;
  }
});

// node_modules/yaml/dist/doc/directives.js
var require_directives = __commonJS({
  "node_modules/yaml/dist/doc/directives.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    var escapeChars = {
      "!": "%21",
      ",": "%2C",
      "[": "%5B",
      "]": "%5D",
      "{": "%7B",
      "}": "%7D"
    };
    var escapeTagName = /* @__PURE__ */ __name((tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]), "escapeTagName");
    var Directives = class _Directives {
      static {
        __name(this, "Directives");
      }
      constructor(yaml, tags) {
        this.docStart = null;
        this.docEnd = false;
        this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
        this.tags = Object.assign({}, _Directives.defaultTags, tags);
      }
      clone() {
        const copy = new _Directives(this.yaml, this.tags);
        copy.docStart = this.docStart;
        return copy;
      }
      /**
       * During parsing, get a Directives instance for the current document and
       * update the stream state according to the current version's spec.
       */
      atDocument() {
        const res = new _Directives(this.yaml, this.tags);
        switch (this.yaml.version) {
          case "1.1":
            this.atNextDocument = true;
            break;
          case "1.2":
            this.atNextDocument = false;
            this.yaml = {
              explicit: _Directives.defaultYaml.explicit,
              version: "1.2"
            };
            this.tags = Object.assign({}, _Directives.defaultTags);
            break;
        }
        return res;
      }
      /**
       * @param onError - May be called even if the action was successful
       * @returns `true` on success
       */
      add(line, onError) {
        if (this.atNextDocument) {
          this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
          this.tags = Object.assign({}, _Directives.defaultTags);
          this.atNextDocument = false;
        }
        const parts = line.trim().split(/[ \t]+/);
        const name = parts.shift();
        switch (name) {
          case "%TAG": {
            if (parts.length !== 2) {
              onError(0, "%TAG directive should contain exactly two parts");
              if (parts.length < 2)
                return false;
            }
            const [handle, prefix] = parts;
            this.tags[handle] = prefix;
            return true;
          }
          case "%YAML": {
            this.yaml.explicit = true;
            if (parts.length !== 1) {
              onError(0, "%YAML directive should contain exactly one part");
              return false;
            }
            const [version] = parts;
            if (version === "1.1" || version === "1.2") {
              this.yaml.version = version;
              return true;
            } else {
              const isValid = /^\d+\.\d+$/.test(version);
              onError(6, `Unsupported YAML version ${version}`, isValid);
              return false;
            }
          }
          default:
            onError(0, `Unknown directive ${name}`, true);
            return false;
        }
      }
      /**
       * Resolves a tag, matching handles to those defined in %TAG directives.
       *
       * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
       *   `'!local'` tag, or `null` if unresolvable.
       */
      tagName(source, onError) {
        if (source === "!")
          return "!";
        if (source[0] !== "!") {
          onError(`Not a valid tag: ${source}`);
          return null;
        }
        if (source[1] === "<") {
          const verbatim = source.slice(2, -1);
          if (verbatim === "!" || verbatim === "!!") {
            onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
            return null;
          }
          if (source[source.length - 1] !== ">")
            onError("Verbatim tags must end with a >");
          return verbatim;
        }
        const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
        if (!suffix)
          onError(`The ${source} tag has no suffix`);
        const prefix = this.tags[handle];
        if (prefix) {
          try {
            return prefix + decodeURIComponent(suffix);
          } catch (error) {
            onError(String(error));
            return null;
          }
        }
        if (handle === "!")
          return source;
        onError(`Could not resolve tag: ${source}`);
        return null;
      }
      /**
       * Given a fully resolved tag, returns its printable string form,
       * taking into account current tag prefixes and defaults.
       */
      tagString(tag) {
        for (const [handle, prefix] of Object.entries(this.tags)) {
          if (tag.startsWith(prefix))
            return handle + escapeTagName(tag.substring(prefix.length));
        }
        return tag[0] === "!" ? tag : `!<${tag}>`;
      }
      toString(doc) {
        const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
        const tagEntries = Object.entries(this.tags);
        let tagNames;
        if (doc && tagEntries.length > 0 && identity.isNode(doc.contents)) {
          const tags = {};
          visit.visit(doc.contents, (_key, node) => {
            if (identity.isNode(node) && node.tag)
              tags[node.tag] = true;
          });
          tagNames = Object.keys(tags);
        } else
          tagNames = [];
        for (const [handle, prefix] of tagEntries) {
          if (handle === "!!" && prefix === "tag:yaml.org,2002:")
            continue;
          if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
            lines.push(`%TAG ${handle} ${prefix}`);
        }
        return lines.join("\n");
      }
    };
    Directives.defaultYaml = { explicit: false, version: "1.2" };
    Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };
    exports.Directives = Directives;
  }
});

// node_modules/yaml/dist/doc/anchors.js
var require_anchors = __commonJS({
  "node_modules/yaml/dist/doc/anchors.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    function anchorIsValid(anchor) {
      if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
        const sa = JSON.stringify(anchor);
        const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
        throw new Error(msg);
      }
      return true;
    }
    __name(anchorIsValid, "anchorIsValid");
    function anchorNames(root) {
      const anchors = /* @__PURE__ */ new Set();
      visit.visit(root, {
        Value(_key, node) {
          if (node.anchor)
            anchors.add(node.anchor);
        }
      });
      return anchors;
    }
    __name(anchorNames, "anchorNames");
    function findNewAnchor(prefix, exclude) {
      for (let i = 1; true; ++i) {
        const name = `${prefix}${i}`;
        if (!exclude.has(name))
          return name;
      }
    }
    __name(findNewAnchor, "findNewAnchor");
    function createNodeAnchors(doc, prefix) {
      const aliasObjects = [];
      const sourceObjects = /* @__PURE__ */ new Map();
      let prevAnchors = null;
      return {
        onAnchor: /* @__PURE__ */ __name((source) => {
          aliasObjects.push(source);
          prevAnchors ?? (prevAnchors = anchorNames(doc));
          const anchor = findNewAnchor(prefix, prevAnchors);
          prevAnchors.add(anchor);
          return anchor;
        }, "onAnchor"),
        /**
         * With circular references, the source node is only resolved after all
         * of its child nodes are. This is why anchors are set only after all of
         * the nodes have been created.
         */
        setAnchors: /* @__PURE__ */ __name(() => {
          for (const source of aliasObjects) {
            const ref = sourceObjects.get(source);
            if (typeof ref === "object" && ref.anchor && (identity.isScalar(ref.node) || identity.isCollection(ref.node))) {
              ref.node.anchor = ref.anchor;
            } else {
              const error = new Error("Failed to resolve repeated object (this should not happen)");
              error.source = source;
              throw error;
            }
          }
        }, "setAnchors"),
        sourceObjects
      };
    }
    __name(createNodeAnchors, "createNodeAnchors");
    exports.anchorIsValid = anchorIsValid;
    exports.anchorNames = anchorNames;
    exports.createNodeAnchors = createNodeAnchors;
    exports.findNewAnchor = findNewAnchor;
  }
});

// node_modules/yaml/dist/doc/applyReviver.js
var require_applyReviver = __commonJS({
  "node_modules/yaml/dist/doc/applyReviver.js"(exports) {
    "use strict";
    function applyReviver(reviver, obj, key, val) {
      if (val && typeof val === "object") {
        if (Array.isArray(val)) {
          for (let i = 0, len = val.length; i < len; ++i) {
            const v0 = val[i];
            const v1 = applyReviver(reviver, val, String(i), v0);
            if (v1 === void 0)
              delete val[i];
            else if (v1 !== v0)
              val[i] = v1;
          }
        } else if (val instanceof Map) {
          for (const k of Array.from(val.keys())) {
            const v0 = val.get(k);
            const v1 = applyReviver(reviver, val, k, v0);
            if (v1 === void 0)
              val.delete(k);
            else if (v1 !== v0)
              val.set(k, v1);
          }
        } else if (val instanceof Set) {
          for (const v0 of Array.from(val)) {
            const v1 = applyReviver(reviver, val, v0, v0);
            if (v1 === void 0)
              val.delete(v0);
            else if (v1 !== v0) {
              val.delete(v0);
              val.add(v1);
            }
          }
        } else {
          for (const [k, v0] of Object.entries(val)) {
            const v1 = applyReviver(reviver, val, k, v0);
            if (v1 === void 0)
              delete val[k];
            else if (v1 !== v0)
              val[k] = v1;
          }
        }
      }
      return reviver.call(obj, key, val);
    }
    __name(applyReviver, "applyReviver");
    exports.applyReviver = applyReviver;
  }
});

// node_modules/yaml/dist/nodes/toJS.js
var require_toJS = __commonJS({
  "node_modules/yaml/dist/nodes/toJS.js"(exports) {
    "use strict";
    var identity = require_identity();
    function toJS(value, arg, ctx) {
      if (Array.isArray(value))
        return value.map((v, i) => toJS(v, String(i), ctx));
      if (value && typeof value.toJSON === "function") {
        if (!ctx || !identity.hasAnchor(value))
          return value.toJSON(arg, ctx);
        const data = { aliasCount: 0, count: 1, res: void 0 };
        ctx.anchors.set(value, data);
        ctx.onCreate = (res2) => {
          data.res = res2;
          delete ctx.onCreate;
        };
        const res = value.toJSON(arg, ctx);
        if (ctx.onCreate)
          ctx.onCreate(res);
        return res;
      }
      if (typeof value === "bigint" && !ctx?.keep)
        return Number(value);
      return value;
    }
    __name(toJS, "toJS");
    exports.toJS = toJS;
  }
});

// node_modules/yaml/dist/nodes/Node.js
var require_Node = __commonJS({
  "node_modules/yaml/dist/nodes/Node.js"(exports) {
    "use strict";
    var applyReviver = require_applyReviver();
    var identity = require_identity();
    var toJS = require_toJS();
    var NodeBase = class {
      static {
        __name(this, "NodeBase");
      }
      constructor(type) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: type });
      }
      /** Create a copy of this node.  */
      clone() {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** A plain JavaScript representation of this node. */
      toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        if (!identity.isDocument(doc))
          throw new TypeError("A document argument is required");
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc,
          keep: true,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this, "", ctx);
        if (typeof onAnchor === "function")
          for (const { count, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
    };
    exports.NodeBase = NodeBase;
  }
});

// node_modules/yaml/dist/nodes/Alias.js
var require_Alias = __commonJS({
  "node_modules/yaml/dist/nodes/Alias.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var visit = require_visit();
    var identity = require_identity();
    var Node = require_Node();
    var toJS = require_toJS();
    var Alias = class extends Node.NodeBase {
      static {
        __name(this, "Alias");
      }
      constructor(source) {
        super(identity.ALIAS);
        this.source = source;
        Object.defineProperty(this, "tag", {
          set() {
            throw new Error("Alias nodes cannot have tags");
          }
        });
      }
      /**
       * Resolve the value of this alias within `doc`, finding the last
       * instance of the `source` anchor before this node.
       */
      resolve(doc, ctx) {
        if (ctx?.maxAliasCount === 0)
          throw new ReferenceError("Alias resolution is disabled");
        let nodes;
        if (ctx?.aliasResolveCache) {
          nodes = ctx.aliasResolveCache;
        } else {
          nodes = [];
          visit.visit(doc, {
            Node: /* @__PURE__ */ __name((_key, node) => {
              if (identity.isAlias(node) || identity.hasAnchor(node))
                nodes.push(node);
            }, "Node")
          });
          if (ctx)
            ctx.aliasResolveCache = nodes;
        }
        let found = void 0;
        for (const node of nodes) {
          if (node === this)
            break;
          if (node.anchor === this.source)
            found = node;
        }
        if (found && ctx) {
          const { anchors: anchors2, doc: doc2, maxAliasCount } = ctx;
          let data = anchors2.get(found);
          if (!data) {
            toJS.toJS(found, null, ctx);
            data = anchors2.get(found);
          }
          if (data?.res === void 0) {
            const msg = "This should not happen: Alias anchor was not resolved?";
            throw new ReferenceError(msg);
          }
          if (maxAliasCount >= 0) {
            data.count += 1;
            if (data.aliasCount === 0)
              data.aliasCount = getAliasCount(doc2, found, anchors2);
            if (data.count * data.aliasCount > maxAliasCount) {
              const msg = "Excessive alias count indicates a resource exhaustion attack";
              throw new ReferenceError(msg);
            }
          }
        }
        return found;
      }
      toJSON(_arg, ctx) {
        if (!ctx)
          return { source: this.source };
        const source = this.resolve(ctx.doc, ctx);
        if (!source) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new ReferenceError(msg);
        }
        return ctx.anchors.get(source).res;
      }
      toString(ctx, _onComment, _onChompKeep) {
        const src = `*${this.source}`;
        if (ctx) {
          anchors.anchorIsValid(this.source);
          if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
            const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
            throw new Error(msg);
          }
          if (ctx.implicitKey)
            return `${src} `;
        }
        return src;
      }
    };
    function getAliasCount(doc, node, anchors2) {
      if (identity.isAlias(node)) {
        const source = node.resolve(doc);
        const anchor = anchors2 && source && anchors2.get(source);
        return anchor ? anchor.count * anchor.aliasCount : 0;
      } else if (identity.isCollection(node)) {
        let count = 0;
        for (const item of node.items) {
          const c = getAliasCount(doc, item, anchors2);
          if (c > count)
            count = c;
        }
        return count;
      } else if (identity.isPair(node)) {
        const kc = getAliasCount(doc, node.key, anchors2);
        const vc = getAliasCount(doc, node.value, anchors2);
        return Math.max(kc, vc);
      }
      return 1;
    }
    __name(getAliasCount, "getAliasCount");
    exports.Alias = Alias;
  }
});

// node_modules/yaml/dist/nodes/Scalar.js
var require_Scalar = __commonJS({
  "node_modules/yaml/dist/nodes/Scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Node = require_Node();
    var toJS = require_toJS();
    var isScalarValue = /* @__PURE__ */ __name((value) => !value || typeof value !== "function" && typeof value !== "object", "isScalarValue");
    var Scalar = class extends Node.NodeBase {
      static {
        __name(this, "Scalar");
      }
      constructor(value) {
        super(identity.SCALAR);
        this.value = value;
      }
      toJSON(arg, ctx) {
        return ctx?.keep ? this.value : toJS.toJS(this.value, arg, ctx);
      }
      toString() {
        return String(this.value);
      }
    };
    Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
    Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
    Scalar.PLAIN = "PLAIN";
    Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
    Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";
    exports.Scalar = Scalar;
    exports.isScalarValue = isScalarValue;
  }
});

// node_modules/yaml/dist/doc/createNode.js
var require_createNode = __commonJS({
  "node_modules/yaml/dist/doc/createNode.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var defaultTagPrefix = "tag:yaml.org,2002:";
    function findTagObject(value, tagName, tags) {
      if (tagName) {
        const match = tags.filter((t) => t.tag === tagName);
        const tagObj = match.find((t) => !t.format) ?? match[0];
        if (!tagObj)
          throw new Error(`Tag ${tagName} not found`);
        return tagObj;
      }
      return tags.find((t) => t.identify?.(value) && !t.format);
    }
    __name(findTagObject, "findTagObject");
    function createNode(value, tagName, ctx) {
      if (identity.isDocument(value))
        value = value.contents;
      if (identity.isNode(value))
        return value;
      if (identity.isPair(value)) {
        const map = ctx.schema[identity.MAP].createNode?.(ctx.schema, null, ctx);
        map.items.push(value);
        return map;
      }
      if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
        value = value.valueOf();
      }
      const { aliasDuplicateObjects, onAnchor, onTagObj, schema, sourceObjects } = ctx;
      let ref = void 0;
      if (aliasDuplicateObjects && value && typeof value === "object") {
        ref = sourceObjects.get(value);
        if (ref) {
          ref.anchor ?? (ref.anchor = onAnchor(value));
          return new Alias.Alias(ref.anchor);
        } else {
          ref = { anchor: null, node: null };
          sourceObjects.set(value, ref);
        }
      }
      if (tagName?.startsWith("!!"))
        tagName = defaultTagPrefix + tagName.slice(2);
      let tagObj = findTagObject(value, tagName, schema.tags);
      if (!tagObj) {
        if (value && typeof value.toJSON === "function") {
          value = value.toJSON();
        }
        if (!value || typeof value !== "object") {
          const node2 = new Scalar.Scalar(value);
          if (ref)
            ref.node = node2;
          return node2;
        }
        tagObj = value instanceof Map ? schema[identity.MAP] : Symbol.iterator in Object(value) ? schema[identity.SEQ] : schema[identity.MAP];
      }
      if (onTagObj) {
        onTagObj(tagObj);
        delete ctx.onTagObj;
      }
      const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar.Scalar(value);
      if (tagName)
        node.tag = tagName;
      else if (!tagObj.default)
        node.tag = tagObj.tag;
      if (ref)
        ref.node = node;
      return node;
    }
    __name(createNode, "createNode");
    exports.createNode = createNode;
  }
});

// node_modules/yaml/dist/nodes/Collection.js
var require_Collection = __commonJS({
  "node_modules/yaml/dist/nodes/Collection.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var identity = require_identity();
    var Node = require_Node();
    function collectionFromPath(schema, path3, value) {
      let v = value;
      for (let i = path3.length - 1; i >= 0; --i) {
        const k = path3[i];
        if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
          const a = [];
          a[k] = v;
          v = a;
        } else {
          v = /* @__PURE__ */ new Map([[k, v]]);
        }
      }
      return createNode.createNode(v, void 0, {
        aliasDuplicateObjects: false,
        keepUndefined: false,
        onAnchor: /* @__PURE__ */ __name(() => {
          throw new Error("This should not happen, please report a bug.");
        }, "onAnchor"),
        schema,
        sourceObjects: /* @__PURE__ */ new Map()
      });
    }
    __name(collectionFromPath, "collectionFromPath");
    var isEmptyPath = /* @__PURE__ */ __name((path3) => path3 == null || typeof path3 === "object" && !!path3[Symbol.iterator]().next().done, "isEmptyPath");
    var Collection = class extends Node.NodeBase {
      static {
        __name(this, "Collection");
      }
      constructor(type, schema) {
        super(type);
        Object.defineProperty(this, "schema", {
          value: schema,
          configurable: true,
          enumerable: false,
          writable: true
        });
      }
      /**
       * Create a copy of this collection.
       *
       * @param schema - If defined, overwrites the original's schema
       */
      clone(schema) {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (schema)
          copy.schema = schema;
        copy.items = copy.items.map((it) => identity.isNode(it) || identity.isPair(it) ? it.clone(schema) : it);
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /**
       * Adds a value to the collection. For `!!map` and `!!omap` the value must
       * be a Pair instance or a `{ key, value }` object, which may not have a key
       * that already exists in the map.
       */
      addIn(path3, value) {
        if (isEmptyPath(path3))
          this.add(value);
        else {
          const [key, ...rest] = path3;
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.addIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
      /**
       * Removes a value from the collection.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path3) {
        const [key, ...rest] = path3;
        if (rest.length === 0)
          return this.delete(key);
        const node = this.get(key, true);
        if (identity.isCollection(node))
          return node.deleteIn(rest);
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path3, keepScalar) {
        const [key, ...rest] = path3;
        const node = this.get(key, true);
        if (rest.length === 0)
          return !keepScalar && identity.isScalar(node) ? node.value : node;
        else
          return identity.isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
      }
      hasAllNullValues(allowScalar) {
        return this.items.every((node) => {
          if (!identity.isPair(node))
            return false;
          const n = node.value;
          return n == null || allowScalar && identity.isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
        });
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       */
      hasIn(path3) {
        const [key, ...rest] = path3;
        if (rest.length === 0)
          return this.has(key);
        const node = this.get(key, true);
        return identity.isCollection(node) ? node.hasIn(rest) : false;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path3, value) {
        const [key, ...rest] = path3;
        if (rest.length === 0) {
          this.set(key, value);
        } else {
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.setIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
    };
    exports.Collection = Collection;
    exports.collectionFromPath = collectionFromPath;
    exports.isEmptyPath = isEmptyPath;
  }
});

// node_modules/yaml/dist/stringify/stringifyComment.js
var require_stringifyComment = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyComment.js"(exports) {
    "use strict";
    var stringifyComment = /* @__PURE__ */ __name((str) => str.replace(/^(?!$)(?: $)?/gm, "#"), "stringifyComment");
    function indentComment(comment, indent) {
      if (/^\n+$/.test(comment))
        return comment.substring(1);
      return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
    }
    __name(indentComment, "indentComment");
    var lineComment = /* @__PURE__ */ __name((str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment, "lineComment");
    exports.indentComment = indentComment;
    exports.lineComment = lineComment;
    exports.stringifyComment = stringifyComment;
  }
});

// node_modules/yaml/dist/stringify/foldFlowLines.js
var require_foldFlowLines = __commonJS({
  "node_modules/yaml/dist/stringify/foldFlowLines.js"(exports) {
    "use strict";
    var FOLD_FLOW = "flow";
    var FOLD_BLOCK = "block";
    var FOLD_QUOTED = "quoted";
    function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
      if (!lineWidth || lineWidth < 0)
        return text;
      if (lineWidth < minContentWidth)
        minContentWidth = 0;
      const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
      if (text.length <= endStep)
        return text;
      const folds = [];
      const escapedFolds = {};
      let end = lineWidth - indent.length;
      if (typeof indentAtStart === "number") {
        if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
          folds.push(0);
        else
          end = lineWidth - indentAtStart;
      }
      let split = void 0;
      let prev = void 0;
      let overflow = false;
      let i = -1;
      let escStart = -1;
      let escEnd = -1;
      if (mode === FOLD_BLOCK) {
        i = consumeMoreIndentedLines(text, i, indent.length);
        if (i !== -1)
          end = i + endStep;
      }
      for (let ch; ch = text[i += 1]; ) {
        if (mode === FOLD_QUOTED && ch === "\\") {
          escStart = i;
          switch (text[i + 1]) {
            case "x":
              i += 3;
              break;
            case "u":
              i += 5;
              break;
            case "U":
              i += 9;
              break;
            default:
              i += 1;
          }
          escEnd = i;
        }
        if (ch === "\n") {
          if (mode === FOLD_BLOCK)
            i = consumeMoreIndentedLines(text, i, indent.length);
          end = i + indent.length + endStep;
          split = void 0;
        } else {
          if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
            const next = text[i + 1];
            if (next && next !== " " && next !== "\n" && next !== "	")
              split = i;
          }
          if (i >= end) {
            if (split) {
              folds.push(split);
              end = split + endStep;
              split = void 0;
            } else if (mode === FOLD_QUOTED) {
              while (prev === " " || prev === "	") {
                prev = ch;
                ch = text[i += 1];
                overflow = true;
              }
              const j = i > escEnd + 1 ? i - 2 : escStart - 1;
              if (escapedFolds[j])
                return text;
              folds.push(j);
              escapedFolds[j] = true;
              end = j + endStep;
              split = void 0;
            } else {
              overflow = true;
            }
          }
        }
        prev = ch;
      }
      if (overflow && onOverflow)
        onOverflow();
      if (folds.length === 0)
        return text;
      if (onFold)
        onFold();
      let res = text.slice(0, folds[0]);
      for (let i2 = 0; i2 < folds.length; ++i2) {
        const fold = folds[i2];
        const end2 = folds[i2 + 1] || text.length;
        if (fold === 0)
          res = `
${indent}${text.slice(0, end2)}`;
        else {
          if (mode === FOLD_QUOTED && escapedFolds[fold])
            res += `${text[fold]}\\`;
          res += `
${indent}${text.slice(fold + 1, end2)}`;
        }
      }
      return res;
    }
    __name(foldFlowLines, "foldFlowLines");
    function consumeMoreIndentedLines(text, i, indent) {
      let end = i;
      let start = i + 1;
      let ch = text[start];
      while (ch === " " || ch === "	") {
        if (i < start + indent) {
          ch = text[++i];
        } else {
          do {
            ch = text[++i];
          } while (ch && ch !== "\n");
          end = i;
          start = i + 1;
          ch = text[start];
        }
      }
      return end;
    }
    __name(consumeMoreIndentedLines, "consumeMoreIndentedLines");
    exports.FOLD_BLOCK = FOLD_BLOCK;
    exports.FOLD_FLOW = FOLD_FLOW;
    exports.FOLD_QUOTED = FOLD_QUOTED;
    exports.foldFlowLines = foldFlowLines;
  }
});

// node_modules/yaml/dist/stringify/stringifyString.js
var require_stringifyString = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyString.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var foldFlowLines = require_foldFlowLines();
    var getFoldOptions = /* @__PURE__ */ __name((ctx, isBlock) => ({
      indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
      lineWidth: ctx.options.lineWidth,
      minContentWidth: ctx.options.minContentWidth
    }), "getFoldOptions");
    var containsDocumentMarker = /* @__PURE__ */ __name((str) => /^(%|---|\.\.\.)/m.test(str), "containsDocumentMarker");
    function lineLengthOverLimit(str, lineWidth, indentLength) {
      if (!lineWidth || lineWidth < 0)
        return false;
      const limit = lineWidth - indentLength;
      const strLen = str.length;
      if (strLen <= limit)
        return false;
      for (let i = 0, start = 0; i < strLen; ++i) {
        if (str[i] === "\n") {
          if (i - start > limit)
            return true;
          start = i + 1;
          if (strLen - start <= limit)
            return false;
        }
      }
      return true;
    }
    __name(lineLengthOverLimit, "lineLengthOverLimit");
    function doubleQuotedString(value, ctx) {
      const json = JSON.stringify(value);
      if (ctx.options.doubleQuotedAsJSON)
        return json;
      const { implicitKey } = ctx;
      const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      let str = "";
      let start = 0;
      for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
        if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
          str += json.slice(start, i) + "\\ ";
          i += 1;
          start = i;
          ch = "\\";
        }
        if (ch === "\\")
          switch (json[i + 1]) {
            case "u":
              {
                str += json.slice(start, i);
                const code = json.substr(i + 2, 4);
                switch (code) {
                  case "0000":
                    str += "\\0";
                    break;
                  case "0007":
                    str += "\\a";
                    break;
                  case "000b":
                    str += "\\v";
                    break;
                  case "001b":
                    str += "\\e";
                    break;
                  case "0085":
                    str += "\\N";
                    break;
                  case "00a0":
                    str += "\\_";
                    break;
                  case "2028":
                    str += "\\L";
                    break;
                  case "2029":
                    str += "\\P";
                    break;
                  default:
                    if (code.substr(0, 2) === "00")
                      str += "\\x" + code.substr(2);
                    else
                      str += json.substr(i, 6);
                }
                i += 5;
                start = i + 1;
              }
              break;
            case "n":
              if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
                i += 1;
              } else {
                str += json.slice(start, i) + "\n\n";
                while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                  str += "\n";
                  i += 2;
                }
                str += indent;
                if (json[i + 2] === " ")
                  str += "\\";
                i += 1;
                start = i + 1;
              }
              break;
            default:
              i += 1;
          }
      }
      str = start ? str + json.slice(start) : json;
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_QUOTED, getFoldOptions(ctx, false));
    }
    __name(doubleQuotedString, "doubleQuotedString");
    function singleQuotedString(value, ctx) {
      if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
        return doubleQuotedString(value, ctx);
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
      return ctx.implicitKey ? res : foldFlowLines.foldFlowLines(res, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    __name(singleQuotedString, "singleQuotedString");
    function quotedString(value, ctx) {
      const { singleQuote } = ctx.options;
      let qs;
      if (singleQuote === false)
        qs = doubleQuotedString;
      else {
        const hasDouble = value.includes('"');
        const hasSingle = value.includes("'");
        if (hasDouble && !hasSingle)
          qs = singleQuotedString;
        else if (hasSingle && !hasDouble)
          qs = doubleQuotedString;
        else
          qs = singleQuote ? singleQuotedString : doubleQuotedString;
      }
      return qs(value, ctx);
    }
    __name(quotedString, "quotedString");
    var blockEndNewlines;
    try {
      blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
    } catch {
      blockEndNewlines = /\n+(?!\n|$)/g;
    }
    function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
      const { blockQuote, commentString, lineWidth } = ctx.options;
      if (!blockQuote || /\n[\t ]+$/.test(value)) {
        return quotedString(value, ctx);
      }
      const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
      const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.Scalar.BLOCK_FOLDED ? false : type === Scalar.Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
      if (!value)
        return literal ? "|\n" : ">\n";
      let chomp;
      let endStart;
      for (endStart = value.length; endStart > 0; --endStart) {
        const ch = value[endStart - 1];
        if (ch !== "\n" && ch !== "	" && ch !== " ")
          break;
      }
      let end = value.substring(endStart);
      const endNlPos = end.indexOf("\n");
      if (endNlPos === -1) {
        chomp = "-";
      } else if (value === end || endNlPos !== end.length - 1) {
        chomp = "+";
        if (onChompKeep)
          onChompKeep();
      } else {
        chomp = "";
      }
      if (end) {
        value = value.slice(0, -end.length);
        if (end[end.length - 1] === "\n")
          end = end.slice(0, -1);
        end = end.replace(blockEndNewlines, `$&${indent}`);
      }
      let startWithSpace = false;
      let startEnd;
      let startNlPos = -1;
      for (startEnd = 0; startEnd < value.length; ++startEnd) {
        const ch = value[startEnd];
        if (ch === " ")
          startWithSpace = true;
        else if (ch === "\n")
          startNlPos = startEnd;
        else
          break;
      }
      let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
      if (start) {
        value = value.substring(start.length);
        start = start.replace(/\n+/g, `$&${indent}`);
      }
      const indentSize = indent ? "2" : "1";
      let header = (startWithSpace ? indentSize : "") + chomp;
      if (comment) {
        header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
        if (onComment)
          onComment();
      }
      if (!literal) {
        const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
        let literalFallback = false;
        const foldOptions = getFoldOptions(ctx, true);
        if (blockQuote !== "folded" && type !== Scalar.Scalar.BLOCK_FOLDED) {
          foldOptions.onOverflow = () => {
            literalFallback = true;
          };
        }
        const body = foldFlowLines.foldFlowLines(`${start}${foldedValue}${end}`, indent, foldFlowLines.FOLD_BLOCK, foldOptions);
        if (!literalFallback)
          return `>${header}
${indent}${body}`;
      }
      value = value.replace(/\n+/g, `$&${indent}`);
      return `|${header}
${indent}${start}${value}${end}`;
    }
    __name(blockString, "blockString");
    function plainString(item, ctx, onComment, onChompKeep) {
      const { type, value } = item;
      const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
      if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
        return quotedString(value, ctx);
      }
      if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
        return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
      }
      if (!implicitKey && !inFlow && type !== Scalar.Scalar.PLAIN && value.includes("\n")) {
        return blockString(item, ctx, onComment, onChompKeep);
      }
      if (containsDocumentMarker(value)) {
        if (indent === "") {
          ctx.forceBlockIndent = true;
          return blockString(item, ctx, onComment, onChompKeep);
        } else if (implicitKey && indent === indentStep) {
          return quotedString(value, ctx);
        }
      }
      const str = value.replace(/\n+/g, `$&
${indent}`);
      if (actualString) {
        const test = /* @__PURE__ */ __name((tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str), "test");
        const { compat, tags } = ctx.doc.schema;
        if (tags.some(test) || compat?.some(test))
          return quotedString(value, ctx);
      }
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    __name(plainString, "plainString");
    function stringifyString(item, ctx, onComment, onChompKeep) {
      const { implicitKey, inFlow } = ctx;
      const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
      let { type } = item;
      if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
        if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
          type = Scalar.Scalar.QUOTE_DOUBLE;
      }
      const _stringify = /* @__PURE__ */ __name((_type) => {
        switch (_type) {
          case Scalar.Scalar.BLOCK_FOLDED:
          case Scalar.Scalar.BLOCK_LITERAL:
            return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
          case Scalar.Scalar.QUOTE_DOUBLE:
            return doubleQuotedString(ss.value, ctx);
          case Scalar.Scalar.QUOTE_SINGLE:
            return singleQuotedString(ss.value, ctx);
          case Scalar.Scalar.PLAIN:
            return plainString(ss, ctx, onComment, onChompKeep);
          default:
            return null;
        }
      }, "_stringify");
      let res = _stringify(type);
      if (res === null) {
        const { defaultKeyType, defaultStringType } = ctx.options;
        const t = implicitKey && defaultKeyType || defaultStringType;
        res = _stringify(t);
        if (res === null)
          throw new Error(`Unsupported default string type ${t}`);
      }
      return res;
    }
    __name(stringifyString, "stringifyString");
    exports.stringifyString = stringifyString;
  }
});

// node_modules/yaml/dist/stringify/stringify.js
var require_stringify = __commonJS({
  "node_modules/yaml/dist/stringify/stringify.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var identity = require_identity();
    var stringifyComment = require_stringifyComment();
    var stringifyString = require_stringifyString();
    function createStringifyContext(doc, options) {
      const opt = Object.assign({
        blockQuote: true,
        commentString: stringifyComment.stringifyComment,
        defaultKeyType: null,
        defaultStringType: "PLAIN",
        directives: null,
        doubleQuotedAsJSON: false,
        doubleQuotedMinMultiLineLength: 40,
        falseStr: "false",
        flowCollectionPadding: true,
        indentSeq: true,
        lineWidth: 80,
        minContentWidth: 20,
        nullStr: "null",
        simpleKeys: false,
        singleQuote: null,
        trailingComma: false,
        trueStr: "true",
        verifyAliasOrder: true
      }, doc.schema.toStringOptions, options);
      let inFlow;
      switch (opt.collectionStyle) {
        case "block":
          inFlow = false;
          break;
        case "flow":
          inFlow = true;
          break;
        default:
          inFlow = null;
      }
      return {
        anchors: /* @__PURE__ */ new Set(),
        doc,
        flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
        indent: "",
        indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
        inFlow,
        options: opt
      };
    }
    __name(createStringifyContext, "createStringifyContext");
    function getTagObject(tags, item) {
      if (item.tag) {
        const match = tags.filter((t) => t.tag === item.tag);
        if (match.length > 0)
          return match.find((t) => t.format === item.format) ?? match[0];
      }
      let tagObj = void 0;
      let obj;
      if (identity.isScalar(item)) {
        obj = item.value;
        let match = tags.filter((t) => t.identify?.(obj));
        if (match.length > 1) {
          const testMatch = match.filter((t) => t.test);
          if (testMatch.length > 0)
            match = testMatch;
        }
        tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
      } else {
        obj = item;
        tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
      }
      if (!tagObj) {
        const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
        throw new Error(`Tag not resolved for ${name} value`);
      }
      return tagObj;
    }
    __name(getTagObject, "getTagObject");
    function stringifyProps(node, tagObj, { anchors: anchors$1, doc }) {
      if (!doc.directives)
        return "";
      const props = [];
      const anchor = (identity.isScalar(node) || identity.isCollection(node)) && node.anchor;
      if (anchor && anchors.anchorIsValid(anchor)) {
        anchors$1.add(anchor);
        props.push(`&${anchor}`);
      }
      const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
      if (tag)
        props.push(doc.directives.tagString(tag));
      return props.join(" ");
    }
    __name(stringifyProps, "stringifyProps");
    function stringify(item, ctx, onComment, onChompKeep) {
      if (identity.isPair(item))
        return item.toString(ctx, onComment, onChompKeep);
      if (identity.isAlias(item)) {
        if (ctx.doc.directives)
          return item.toString(ctx);
        if (ctx.resolvedAliases?.has(item)) {
          throw new TypeError(`Cannot stringify circular structure without alias nodes`);
        } else {
          if (ctx.resolvedAliases)
            ctx.resolvedAliases.add(item);
          else
            ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
          item = item.resolve(ctx.doc);
        }
      }
      let tagObj = void 0;
      const node = identity.isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: /* @__PURE__ */ __name((o) => tagObj = o, "onTagObj") });
      tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
      const props = stringifyProps(node, tagObj, ctx);
      if (props.length > 0)
        ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
      const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity.isScalar(node) ? stringifyString.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
      if (!props)
        return str;
      return identity.isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
    }
    __name(stringify, "stringify");
    exports.createStringifyContext = createStringifyContext;
    exports.stringify = stringify;
  }
});

// node_modules/yaml/dist/stringify/stringifyPair.js
var require_stringifyPair = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyPair.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
      const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
      let keyComment = identity.isNode(key) && key.comment || null;
      if (simpleKeys) {
        if (keyComment) {
          throw new Error("With simple keys, key nodes cannot have comments");
        }
        if (identity.isCollection(key) || !identity.isNode(key) && typeof key === "object") {
          const msg = "With simple keys, collection cannot be used as a key value";
          throw new Error(msg);
        }
      }
      let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || identity.isCollection(key) || (identity.isScalar(key) ? key.type === Scalar.Scalar.BLOCK_FOLDED || key.type === Scalar.Scalar.BLOCK_LITERAL : typeof key === "object"));
      ctx = Object.assign({}, ctx, {
        allNullValues: false,
        implicitKey: !explicitKey && (simpleKeys || !allNullValues),
        indent: indent + indentStep
      });
      let keyCommentDone = false;
      let chompKeep = false;
      let str = stringify.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
      if (!explicitKey && !ctx.inFlow && str.length > 1024) {
        if (simpleKeys)
          throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
        explicitKey = true;
      }
      if (ctx.inFlow) {
        if (allNullValues || value == null) {
          if (keyCommentDone && onComment)
            onComment();
          return str === "" ? "?" : explicitKey ? `? ${str}` : str;
        }
      } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
        str = `? ${str}`;
        if (keyComment && !keyCommentDone) {
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        } else if (chompKeep && onChompKeep)
          onChompKeep();
        return str;
      }
      if (keyCommentDone)
        keyComment = null;
      if (explicitKey) {
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        str = `? ${str}
${indent}:`;
      } else {
        str = `${str}:`;
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
      }
      let vsb, vcb, valueComment;
      if (identity.isNode(value)) {
        vsb = !!value.spaceBefore;
        vcb = value.commentBefore;
        valueComment = value.comment;
      } else {
        vsb = false;
        vcb = null;
        valueComment = null;
        if (value && typeof value === "object")
          value = doc.createNode(value);
      }
      ctx.implicitKey = false;
      if (!explicitKey && !keyComment && identity.isScalar(value))
        ctx.indentAtStart = str.length + 1;
      chompKeep = false;
      if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && identity.isSeq(value) && !value.flow && !value.tag && !value.anchor) {
        ctx.indent = ctx.indent.substring(2);
      }
      let valueCommentDone = false;
      const valueStr = stringify.stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
      let ws = " ";
      if (keyComment || vsb || vcb) {
        ws = vsb ? "\n" : "";
        if (vcb) {
          const cs = commentString(vcb);
          ws += `
${stringifyComment.indentComment(cs, ctx.indent)}`;
        }
        if (valueStr === "" && !ctx.inFlow) {
          if (ws === "\n" && valueComment)
            ws = "\n\n";
        } else {
          ws += `
${ctx.indent}`;
        }
      } else if (!explicitKey && identity.isCollection(value)) {
        const vs0 = valueStr[0];
        const nl0 = valueStr.indexOf("\n");
        const hasNewline = nl0 !== -1;
        const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
        if (hasNewline || !flow) {
          let hasPropsLine = false;
          if (hasNewline && (vs0 === "&" || vs0 === "!")) {
            let sp0 = valueStr.indexOf(" ");
            if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
              sp0 = valueStr.indexOf(" ", sp0 + 1);
            }
            if (sp0 === -1 || nl0 < sp0)
              hasPropsLine = true;
          }
          if (!hasPropsLine)
            ws = `
${ctx.indent}`;
        }
      } else if (valueStr === "" || valueStr[0] === "\n") {
        ws = "";
      }
      str += ws + valueStr;
      if (ctx.inFlow) {
        if (valueCommentDone && onComment)
          onComment();
      } else if (valueComment && !valueCommentDone) {
        str += stringifyComment.lineComment(str, ctx.indent, commentString(valueComment));
      } else if (chompKeep && onChompKeep) {
        onChompKeep();
      }
      return str;
    }
    __name(stringifyPair, "stringifyPair");
    exports.stringifyPair = stringifyPair;
  }
});

// node_modules/yaml/dist/log.js
var require_log = __commonJS({
  "node_modules/yaml/dist/log.js"(exports) {
    "use strict";
    var node_process = __require("process");
    function debug(logLevel, ...messages) {
      if (logLevel === "debug")
        console.log(...messages);
    }
    __name(debug, "debug");
    function warn(logLevel, warning) {
      if (logLevel === "debug" || logLevel === "warn") {
        if (typeof node_process.emitWarning === "function")
          node_process.emitWarning(warning);
        else
          console.warn(warning);
      }
    }
    __name(warn, "warn");
    exports.debug = debug;
    exports.warn = warn;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/merge.js
var require_merge = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/merge.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var MERGE_KEY = "<<";
    var merge = {
      identify: /* @__PURE__ */ __name((value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY, "identify"),
      default: "key",
      tag: "tag:yaml.org,2002:merge",
      test: /^<<$/,
      resolve: /* @__PURE__ */ __name(() => Object.assign(new Scalar.Scalar(Symbol(MERGE_KEY)), {
        addToJSMap: addMergeToJSMap
      }), "resolve"),
      stringify: /* @__PURE__ */ __name(() => MERGE_KEY, "stringify")
    };
    var isMergeKey = /* @__PURE__ */ __name((ctx, key) => (merge.identify(key) || identity.isScalar(key) && (!key.type || key.type === Scalar.Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default), "isMergeKey");
    function addMergeToJSMap(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (identity.isSeq(source))
        for (const it of source.items)
          mergeValue(ctx, map, it);
      else if (Array.isArray(source))
        for (const it of source)
          mergeValue(ctx, map, it);
      else
        mergeValue(ctx, map, source);
    }
    __name(addMergeToJSMap, "addMergeToJSMap");
    function mergeValue(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (!identity.isMap(source))
        throw new Error("Merge sources must be maps or map aliases");
      const srcMap = source.toJSON(null, ctx, Map);
      for (const [key, value2] of srcMap) {
        if (map instanceof Map) {
          if (!map.has(key))
            map.set(key, value2);
        } else if (map instanceof Set) {
          map.add(key);
        } else if (!Object.prototype.hasOwnProperty.call(map, key)) {
          Object.defineProperty(map, key, {
            value: value2,
            writable: true,
            enumerable: true,
            configurable: true
          });
        }
      }
      return map;
    }
    __name(mergeValue, "mergeValue");
    function resolveAliasValue(ctx, value) {
      return ctx && identity.isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
    }
    __name(resolveAliasValue, "resolveAliasValue");
    exports.addMergeToJSMap = addMergeToJSMap;
    exports.isMergeKey = isMergeKey;
    exports.merge = merge;
  }
});

// node_modules/yaml/dist/nodes/addPairToJSMap.js
var require_addPairToJSMap = __commonJS({
  "node_modules/yaml/dist/nodes/addPairToJSMap.js"(exports) {
    "use strict";
    var log = require_log();
    var merge = require_merge();
    var stringify = require_stringify();
    var identity = require_identity();
    var toJS = require_toJS();
    function addPairToJSMap(ctx, map, { key, value }) {
      if (identity.isNode(key) && key.addToJSMap)
        key.addToJSMap(ctx, map, value);
      else if (merge.isMergeKey(ctx, key))
        merge.addMergeToJSMap(ctx, map, value);
      else {
        const jsKey = toJS.toJS(key, "", ctx);
        if (map instanceof Map) {
          map.set(jsKey, toJS.toJS(value, jsKey, ctx));
        } else if (map instanceof Set) {
          map.add(jsKey);
        } else {
          const stringKey = stringifyKey(key, jsKey, ctx);
          const jsValue = toJS.toJS(value, stringKey, ctx);
          if (stringKey in map)
            Object.defineProperty(map, stringKey, {
              value: jsValue,
              writable: true,
              enumerable: true,
              configurable: true
            });
          else
            map[stringKey] = jsValue;
        }
      }
      return map;
    }
    __name(addPairToJSMap, "addPairToJSMap");
    function stringifyKey(key, jsKey, ctx) {
      if (jsKey === null)
        return "";
      if (typeof jsKey !== "object")
        return String(jsKey);
      if (identity.isNode(key) && ctx?.doc) {
        const strCtx = stringify.createStringifyContext(ctx.doc, {});
        strCtx.anchors = /* @__PURE__ */ new Set();
        for (const node of ctx.anchors.keys())
          strCtx.anchors.add(node.anchor);
        strCtx.inFlow = true;
        strCtx.inStringifyKey = true;
        const strKey = key.toString(strCtx);
        if (!ctx.mapKeyWarned) {
          let jsonStr = JSON.stringify(strKey);
          if (jsonStr.length > 40)
            jsonStr = jsonStr.substring(0, 36) + '..."';
          log.warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
          ctx.mapKeyWarned = true;
        }
        return strKey;
      }
      return JSON.stringify(jsKey);
    }
    __name(stringifyKey, "stringifyKey");
    exports.addPairToJSMap = addPairToJSMap;
  }
});

// node_modules/yaml/dist/nodes/Pair.js
var require_Pair = __commonJS({
  "node_modules/yaml/dist/nodes/Pair.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyPair = require_stringifyPair();
    var addPairToJSMap = require_addPairToJSMap();
    var identity = require_identity();
    function createPair(key, value, ctx) {
      const k = createNode.createNode(key, void 0, ctx);
      const v = createNode.createNode(value, void 0, ctx);
      return new Pair(k, v);
    }
    __name(createPair, "createPair");
    var Pair = class _Pair {
      static {
        __name(this, "Pair");
      }
      constructor(key, value = null) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.PAIR });
        this.key = key;
        this.value = value;
      }
      clone(schema) {
        let { key, value } = this;
        if (identity.isNode(key))
          key = key.clone(schema);
        if (identity.isNode(value))
          value = value.clone(schema);
        return new _Pair(key, value);
      }
      toJSON(_, ctx) {
        const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        return addPairToJSMap.addPairToJSMap(ctx, pair, this);
      }
      toString(ctx, onComment, onChompKeep) {
        return ctx?.doc ? stringifyPair.stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
      }
    };
    exports.Pair = Pair;
    exports.createPair = createPair;
  }
});

// node_modules/yaml/dist/stringify/stringifyCollection.js
var require_stringifyCollection = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyCollection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyCollection(collection, ctx, options) {
      const flow = ctx.inFlow ?? collection.flow;
      const stringify2 = flow ? stringifyFlowCollection : stringifyBlockCollection;
      return stringify2(collection, ctx, options);
    }
    __name(stringifyCollection, "stringifyCollection");
    function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
      const { indent, options: { commentString } } = ctx;
      const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
      let chompKeep = false;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment2 = null;
        if (identity.isNode(item)) {
          if (!chompKeep && item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
          if (item.comment)
            comment2 = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (!chompKeep && ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
          }
        }
        chompKeep = false;
        let str2 = stringify.stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
        if (comment2)
          str2 += stringifyComment.lineComment(str2, itemIndent, commentString(comment2));
        if (chompKeep && comment2)
          chompKeep = false;
        lines.push(blockItemPrefix + str2);
      }
      let str;
      if (lines.length === 0) {
        str = flowChars.start + flowChars.end;
      } else {
        str = lines[0];
        for (let i = 1; i < lines.length; ++i) {
          const line = lines[i];
          str += line ? `
${indent}${line}` : "\n";
        }
      }
      if (comment) {
        str += "\n" + stringifyComment.indentComment(commentString(comment), indent);
        if (onComment)
          onComment();
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    __name(stringifyBlockCollection, "stringifyBlockCollection");
    function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
      const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
      itemIndent += indentStep;
      const itemCtx = Object.assign({}, ctx, {
        indent: itemIndent,
        inFlow: true,
        type: null
      });
      let reqNewline = false;
      let linesAtValue = 0;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment = null;
        if (identity.isNode(item)) {
          if (item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, false);
          if (item.comment)
            comment = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, false);
            if (ik.comment)
              reqNewline = true;
          }
          const iv = identity.isNode(item.value) ? item.value : null;
          if (iv) {
            if (iv.comment)
              comment = iv.comment;
            if (iv.commentBefore)
              reqNewline = true;
          } else if (item.value == null && ik?.comment) {
            comment = ik.comment;
          }
        }
        if (comment)
          reqNewline = true;
        let str = stringify.stringify(item, itemCtx, () => comment = null);
        reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
        if (i < items.length - 1) {
          str += ",";
        } else if (ctx.options.trailingComma) {
          if (ctx.options.lineWidth > 0) {
            reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
          }
          if (reqNewline) {
            str += ",";
          }
        }
        if (comment)
          str += stringifyComment.lineComment(str, itemIndent, commentString(comment));
        lines.push(str);
        linesAtValue = lines.length;
      }
      const { start, end } = flowChars;
      if (lines.length === 0) {
        return start + end;
      } else {
        if (!reqNewline) {
          const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
          reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
        }
        if (reqNewline) {
          let str = start;
          for (const line of lines)
            str += line ? `
${indentStep}${indent}${line}` : "\n";
          return `${str}
${indent}${end}`;
        } else {
          return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
        }
      }
    }
    __name(stringifyFlowCollection, "stringifyFlowCollection");
    function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
      if (comment && chompKeep)
        comment = comment.replace(/^\n+/, "");
      if (comment) {
        const ic = stringifyComment.indentComment(commentString(comment), indent);
        lines.push(ic.trimStart());
      }
    }
    __name(addCommentBefore, "addCommentBefore");
    exports.stringifyCollection = stringifyCollection;
  }
});

// node_modules/yaml/dist/nodes/YAMLMap.js
var require_YAMLMap = __commonJS({
  "node_modules/yaml/dist/nodes/YAMLMap.js"(exports) {
    "use strict";
    var stringifyCollection = require_stringifyCollection();
    var addPairToJSMap = require_addPairToJSMap();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    function findPair(items, key) {
      const k = identity.isScalar(key) ? key.value : key;
      for (const it of items) {
        if (identity.isPair(it)) {
          if (it.key === key || it.key === k)
            return it;
          if (identity.isScalar(it.key) && it.key.value === k)
            return it;
        }
      }
      return void 0;
    }
    __name(findPair, "findPair");
    var YAMLMap = class extends Collection.Collection {
      static {
        __name(this, "YAMLMap");
      }
      static get tagName() {
        return "tag:yaml.org,2002:map";
      }
      constructor(schema) {
        super(identity.MAP, schema);
        this.items = [];
      }
      /**
       * A generic collection parsing method that can be extended
       * to other node classes that inherit from YAMLMap
       */
      static from(schema, obj, ctx) {
        const { keepUndefined, replacer } = ctx;
        const map = new this(schema);
        const add = /* @__PURE__ */ __name((key, value) => {
          if (typeof replacer === "function")
            value = replacer.call(obj, key, value);
          else if (Array.isArray(replacer) && !replacer.includes(key))
            return;
          if (value !== void 0 || keepUndefined)
            map.items.push(Pair.createPair(key, value, ctx));
        }, "add");
        if (obj instanceof Map) {
          for (const [key, value] of obj)
            add(key, value);
        } else if (obj && typeof obj === "object") {
          for (const key of Object.keys(obj))
            add(key, obj[key]);
        }
        if (typeof schema.sortMapEntries === "function") {
          map.items.sort(schema.sortMapEntries);
        }
        return map;
      }
      /**
       * Adds a value to the collection.
       *
       * @param overwrite - If not set `true`, using a key that is already in the
       *   collection will throw. Otherwise, overwrites the previous value.
       */
      add(pair, overwrite) {
        let _pair;
        if (identity.isPair(pair))
          _pair = pair;
        else if (!pair || typeof pair !== "object" || !("key" in pair)) {
          _pair = new Pair.Pair(pair, pair?.value);
        } else
          _pair = new Pair.Pair(pair.key, pair.value);
        const prev = findPair(this.items, _pair.key);
        const sortEntries = this.schema?.sortMapEntries;
        if (prev) {
          if (!overwrite)
            throw new Error(`Key ${_pair.key} already set`);
          if (identity.isScalar(prev.value) && Scalar.isScalarValue(_pair.value))
            prev.value.value = _pair.value;
          else
            prev.value = _pair.value;
        } else if (sortEntries) {
          const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
          if (i === -1)
            this.items.push(_pair);
          else
            this.items.splice(i, 0, _pair);
        } else {
          this.items.push(_pair);
        }
      }
      delete(key) {
        const it = findPair(this.items, key);
        if (!it)
          return false;
        const del = this.items.splice(this.items.indexOf(it), 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const it = findPair(this.items, key);
        const node = it?.value;
        return (!keepScalar && identity.isScalar(node) ? node.value : node) ?? void 0;
      }
      has(key) {
        return !!findPair(this.items, key);
      }
      set(key, value) {
        this.add(new Pair.Pair(key, value), true);
      }
      /**
       * @param ctx - Conversion context, originally set in Document#toJS()
       * @param {Class} Type - If set, forces the returned collection type
       * @returns Instance of Type, Map, or Object
       */
      toJSON(_, ctx, Type) {
        const map = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const item of this.items)
          addPairToJSMap.addPairToJSMap(ctx, map, item);
        return map;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        for (const item of this.items) {
          if (!identity.isPair(item))
            throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
        }
        if (!ctx.allNullValues && this.hasAllNullValues(false))
          ctx = Object.assign({}, ctx, { allNullValues: true });
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "",
          flowChars: { start: "{", end: "}" },
          itemIndent: ctx.indent || "",
          onChompKeep,
          onComment
        });
      }
    };
    exports.YAMLMap = YAMLMap;
    exports.findPair = findPair;
  }
});

// node_modules/yaml/dist/schema/common/map.js
var require_map = __commonJS({
  "node_modules/yaml/dist/schema/common/map.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLMap = require_YAMLMap();
    var map = {
      collection: "map",
      default: true,
      nodeClass: YAMLMap.YAMLMap,
      tag: "tag:yaml.org,2002:map",
      resolve(map2, onError) {
        if (!identity.isMap(map2))
          onError("Expected a mapping for this tag");
        return map2;
      },
      createNode: /* @__PURE__ */ __name((schema, obj, ctx) => YAMLMap.YAMLMap.from(schema, obj, ctx), "createNode")
    };
    exports.map = map;
  }
});

// node_modules/yaml/dist/nodes/YAMLSeq.js
var require_YAMLSeq = __commonJS({
  "node_modules/yaml/dist/nodes/YAMLSeq.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyCollection = require_stringifyCollection();
    var Collection = require_Collection();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var toJS = require_toJS();
    var YAMLSeq = class extends Collection.Collection {
      static {
        __name(this, "YAMLSeq");
      }
      static get tagName() {
        return "tag:yaml.org,2002:seq";
      }
      constructor(schema) {
        super(identity.SEQ, schema);
        this.items = [];
      }
      add(value) {
        this.items.push(value);
      }
      /**
       * Removes a value from the collection.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       *
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return false;
        const del = this.items.splice(idx, 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return void 0;
        const it = this.items[idx];
        return !keepScalar && identity.isScalar(it) ? it.value : it;
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       */
      has(key) {
        const idx = asItemIndex(key);
        return typeof idx === "number" && idx < this.items.length;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       *
       * If `key` does not contain a representation of an integer, this will throw.
       * It may be wrapped in a `Scalar`.
       */
      set(key, value) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          throw new Error(`Expected a valid index, not ${key}.`);
        const prev = this.items[idx];
        if (identity.isScalar(prev) && Scalar.isScalarValue(value))
          prev.value = value;
        else
          this.items[idx] = value;
      }
      toJSON(_, ctx) {
        const seq = [];
        if (ctx?.onCreate)
          ctx.onCreate(seq);
        let i = 0;
        for (const item of this.items)
          seq.push(toJS.toJS(item, String(i++), ctx));
        return seq;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "- ",
          flowChars: { start: "[", end: "]" },
          itemIndent: (ctx.indent || "") + "  ",
          onChompKeep,
          onComment
        });
      }
      static from(schema, obj, ctx) {
        const { replacer } = ctx;
        const seq = new this(schema);
        if (obj && Symbol.iterator in Object(obj)) {
          let i = 0;
          for (let it of obj) {
            if (typeof replacer === "function") {
              const key = obj instanceof Set ? it : String(i++);
              it = replacer.call(obj, key, it);
            }
            seq.items.push(createNode.createNode(it, void 0, ctx));
          }
        }
        return seq;
      }
    };
    function asItemIndex(key) {
      let idx = identity.isScalar(key) ? key.value : key;
      if (idx && typeof idx === "string")
        idx = Number(idx);
      return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
    }
    __name(asItemIndex, "asItemIndex");
    exports.YAMLSeq = YAMLSeq;
  }
});

// node_modules/yaml/dist/schema/common/seq.js
var require_seq = __commonJS({
  "node_modules/yaml/dist/schema/common/seq.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLSeq = require_YAMLSeq();
    var seq = {
      collection: "seq",
      default: true,
      nodeClass: YAMLSeq.YAMLSeq,
      tag: "tag:yaml.org,2002:seq",
      resolve(seq2, onError) {
        if (!identity.isSeq(seq2))
          onError("Expected a sequence for this tag");
        return seq2;
      },
      createNode: /* @__PURE__ */ __name((schema, obj, ctx) => YAMLSeq.YAMLSeq.from(schema, obj, ctx), "createNode")
    };
    exports.seq = seq;
  }
});

// node_modules/yaml/dist/schema/common/string.js
var require_string = __commonJS({
  "node_modules/yaml/dist/schema/common/string.js"(exports) {
    "use strict";
    var stringifyString = require_stringifyString();
    var string = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "string", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: /* @__PURE__ */ __name((str) => str, "resolve"),
      stringify(item, ctx, onComment, onChompKeep) {
        ctx = Object.assign({ actualString: true }, ctx);
        return stringifyString.stringifyString(item, ctx, onComment, onChompKeep);
      }
    };
    exports.string = string;
  }
});

// node_modules/yaml/dist/schema/common/null.js
var require_null = __commonJS({
  "node_modules/yaml/dist/schema/common/null.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var nullTag = {
      identify: /* @__PURE__ */ __name((value) => value == null, "identify"),
      createNode: /* @__PURE__ */ __name(() => new Scalar.Scalar(null), "createNode"),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^(?:~|[Nn]ull|NULL)?$/,
      resolve: /* @__PURE__ */ __name(() => new Scalar.Scalar(null), "resolve"),
      stringify: /* @__PURE__ */ __name(({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr, "stringify")
    };
    exports.nullTag = nullTag;
  }
});

// node_modules/yaml/dist/schema/core/bool.js
var require_bool = __commonJS({
  "node_modules/yaml/dist/schema/core/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var boolTag = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "boolean", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
      resolve: /* @__PURE__ */ __name((str) => new Scalar.Scalar(str[0] === "t" || str[0] === "T"), "resolve"),
      stringify({ source, value }, ctx) {
        if (source && boolTag.test.test(source)) {
          const sv = source[0] === "t" || source[0] === "T";
          if (value === sv)
            return source;
        }
        return value ? ctx.options.trueStr : ctx.options.falseStr;
      }
    };
    exports.boolTag = boolTag;
  }
});

// node_modules/yaml/dist/stringify/stringifyNumber.js
var require_stringifyNumber = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyNumber.js"(exports) {
    "use strict";
    function stringifyNumber({ format, minFractionDigits, tag, value }) {
      if (typeof value === "bigint")
        return String(value);
      const num = typeof value === "number" ? value : Number(value);
      if (!isFinite(num))
        return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
      let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
      if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
        let i = n.indexOf(".");
        if (i < 0) {
          i = n.length;
          n += ".";
        }
        let d = minFractionDigits - (n.length - i - 1);
        while (d-- > 0)
          n += "0";
      }
      return n;
    }
    __name(stringifyNumber, "stringifyNumber");
    exports.stringifyNumber = stringifyNumber;
  }
});

// node_modules/yaml/dist/schema/core/float.js
var require_float = __commonJS({
  "node_modules/yaml/dist/schema/core/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: /* @__PURE__ */ __name((str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY, "resolve"),
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
      resolve: /* @__PURE__ */ __name((str) => parseFloat(str), "resolve"),
      stringify(node) {
        const num = Number(node.value);
        return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str));
        const dot = str.indexOf(".");
        if (dot !== -1 && str[str.length - 1] === "0")
          node.minFractionDigits = str.length - dot - 1;
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// node_modules/yaml/dist/schema/core/int.js
var require_int = __commonJS({
  "node_modules/yaml/dist/schema/core/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = /* @__PURE__ */ __name((value) => typeof value === "bigint" || Number.isInteger(value), "intIdentify");
    var intResolve = /* @__PURE__ */ __name((str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix), "intResolve");
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value) && value >= 0)
        return prefix + value.toString(radix);
      return stringifyNumber.stringifyNumber(node);
    }
    __name(intStringify, "intStringify");
    var intOct = {
      identify: /* @__PURE__ */ __name((value) => intIdentify(value) && value >= 0, "identify"),
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^0o[0-7]+$/,
      resolve: /* @__PURE__ */ __name((str, _onError, opt) => intResolve(str, 2, 8, opt), "resolve"),
      stringify: /* @__PURE__ */ __name((node) => intStringify(node, 8, "0o"), "stringify")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9]+$/,
      resolve: /* @__PURE__ */ __name((str, _onError, opt) => intResolve(str, 0, 10, opt), "resolve"),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: /* @__PURE__ */ __name((value) => intIdentify(value) && value >= 0, "identify"),
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^0x[0-9a-fA-F]+$/,
      resolve: /* @__PURE__ */ __name((str, _onError, opt) => intResolve(str, 2, 16, opt), "resolve"),
      stringify: /* @__PURE__ */ __name((node) => intStringify(node, 16, "0x"), "stringify")
    };
    exports.int = int;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// node_modules/yaml/dist/schema/core/schema.js
var require_schema = __commonJS({
  "node_modules/yaml/dist/schema/core/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool = require_bool();
    var float = require_float();
    var int = require_int();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool.boolTag,
      int.intOct,
      int.int,
      int.intHex,
      float.floatNaN,
      float.floatExp,
      float.float
    ];
    exports.schema = schema;
  }
});

// node_modules/yaml/dist/schema/json/schema.js
var require_schema2 = __commonJS({
  "node_modules/yaml/dist/schema/json/schema.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var map = require_map();
    var seq = require_seq();
    function intIdentify(value) {
      return typeof value === "bigint" || Number.isInteger(value);
    }
    __name(intIdentify, "intIdentify");
    var stringifyJSON = /* @__PURE__ */ __name(({ value }) => JSON.stringify(value), "stringifyJSON");
    var jsonScalars = [
      {
        identify: /* @__PURE__ */ __name((value) => typeof value === "string", "identify"),
        default: true,
        tag: "tag:yaml.org,2002:str",
        resolve: /* @__PURE__ */ __name((str) => str, "resolve"),
        stringify: stringifyJSON
      },
      {
        identify: /* @__PURE__ */ __name((value) => value == null, "identify"),
        createNode: /* @__PURE__ */ __name(() => new Scalar.Scalar(null), "createNode"),
        default: true,
        tag: "tag:yaml.org,2002:null",
        test: /^null$/,
        resolve: /* @__PURE__ */ __name(() => null, "resolve"),
        stringify: stringifyJSON
      },
      {
        identify: /* @__PURE__ */ __name((value) => typeof value === "boolean", "identify"),
        default: true,
        tag: "tag:yaml.org,2002:bool",
        test: /^true$|^false$/,
        resolve: /* @__PURE__ */ __name((str) => str === "true", "resolve"),
        stringify: stringifyJSON
      },
      {
        identify: intIdentify,
        default: true,
        tag: "tag:yaml.org,2002:int",
        test: /^-?(?:0|[1-9][0-9]*)$/,
        resolve: /* @__PURE__ */ __name((str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10), "resolve"),
        stringify: /* @__PURE__ */ __name(({ value }) => intIdentify(value) ? value.toString() : JSON.stringify(value), "stringify")
      },
      {
        identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
        default: true,
        tag: "tag:yaml.org,2002:float",
        test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
        resolve: /* @__PURE__ */ __name((str) => parseFloat(str), "resolve"),
        stringify: stringifyJSON
      }
    ];
    var jsonError = {
      default: true,
      tag: "",
      test: /^/,
      resolve(str, onError) {
        onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
        return str;
      }
    };
    var schema = [map.map, seq.seq].concat(jsonScalars, jsonError);
    exports.schema = schema;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/binary.js
var require_binary = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/binary.js"(exports) {
    "use strict";
    var node_buffer = __require("buffer");
    var Scalar = require_Scalar();
    var stringifyString = require_stringifyString();
    var binary = {
      identify: /* @__PURE__ */ __name((value) => value instanceof Uint8Array, "identify"),
      // Buffer inherits from Uint8Array
      default: false,
      tag: "tag:yaml.org,2002:binary",
      /**
       * Returns a Buffer in node and an Uint8Array in browsers
       *
       * To use the resulting buffer as an image, you'll want to do something like:
       *
       *   const blob = new Blob([buffer], { type: 'image/jpeg' })
       *   document.querySelector('#photo').src = URL.createObjectURL(blob)
       */
      resolve(src, onError) {
        if (typeof node_buffer.Buffer === "function") {
          return node_buffer.Buffer.from(src, "base64");
        } else if (typeof atob === "function") {
          const str = atob(src.replace(/[\n\r]/g, ""));
          const buffer = new Uint8Array(str.length);
          for (let i = 0; i < str.length; ++i)
            buffer[i] = str.charCodeAt(i);
          return buffer;
        } else {
          onError("This environment does not support reading binary tags; either Buffer or atob is required");
          return src;
        }
      },
      stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
        if (!value)
          return "";
        const buf = value;
        let str;
        if (typeof node_buffer.Buffer === "function") {
          str = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
        } else if (typeof btoa === "function") {
          let s = "";
          for (let i = 0; i < buf.length; ++i)
            s += String.fromCharCode(buf[i]);
          str = btoa(s);
        } else {
          throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
        }
        type ?? (type = Scalar.Scalar.BLOCK_LITERAL);
        if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
          const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
          const n = Math.ceil(str.length / lineWidth);
          const lines = new Array(n);
          for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
            lines[i] = str.substr(o, lineWidth);
          }
          str = lines.join(type === Scalar.Scalar.BLOCK_LITERAL ? "\n" : " ");
        }
        return stringifyString.stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
      }
    };
    exports.binary = binary;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/pairs.js
var require_pairs = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/pairs.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLSeq = require_YAMLSeq();
    function resolvePairs(seq, onError) {
      if (identity.isSeq(seq)) {
        for (let i = 0; i < seq.items.length; ++i) {
          let item = seq.items[i];
          if (identity.isPair(item))
            continue;
          else if (identity.isMap(item)) {
            if (item.items.length > 1)
              onError("Each pair must have its own sequence indicator");
            const pair = item.items[0] || new Pair.Pair(new Scalar.Scalar(null));
            if (item.commentBefore)
              pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
            if (item.comment) {
              const cn = pair.value ?? pair.key;
              cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
            }
            item = pair;
          }
          seq.items[i] = identity.isPair(item) ? item : new Pair.Pair(item);
        }
      } else
        onError("Expected a sequence for this tag");
      return seq;
    }
    __name(resolvePairs, "resolvePairs");
    function createPairs(schema, iterable, ctx) {
      const { replacer } = ctx;
      const pairs2 = new YAMLSeq.YAMLSeq(schema);
      pairs2.tag = "tag:yaml.org,2002:pairs";
      let i = 0;
      if (iterable && Symbol.iterator in Object(iterable))
        for (let it of iterable) {
          if (typeof replacer === "function")
            it = replacer.call(iterable, String(i++), it);
          let key, value;
          if (Array.isArray(it)) {
            if (it.length === 2) {
              key = it[0];
              value = it[1];
            } else
              throw new TypeError(`Expected [key, value] tuple: ${it}`);
          } else if (it && it instanceof Object) {
            const keys = Object.keys(it);
            if (keys.length === 1) {
              key = keys[0];
              value = it[key];
            } else {
              throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
            }
          } else {
            key = it;
          }
          pairs2.items.push(Pair.createPair(key, value, ctx));
        }
      return pairs2;
    }
    __name(createPairs, "createPairs");
    var pairs = {
      collection: "seq",
      default: false,
      tag: "tag:yaml.org,2002:pairs",
      resolve: resolvePairs,
      createNode: createPairs
    };
    exports.createPairs = createPairs;
    exports.pairs = pairs;
    exports.resolvePairs = resolvePairs;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/omap.js
var require_omap = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/omap.js"(exports) {
    "use strict";
    var identity = require_identity();
    var toJS = require_toJS();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var pairs = require_pairs();
    var YAMLOMap = class _YAMLOMap extends YAMLSeq.YAMLSeq {
      static {
        __name(this, "YAMLOMap");
      }
      constructor() {
        super();
        this.add = YAMLMap.YAMLMap.prototype.add.bind(this);
        this.delete = YAMLMap.YAMLMap.prototype.delete.bind(this);
        this.get = YAMLMap.YAMLMap.prototype.get.bind(this);
        this.has = YAMLMap.YAMLMap.prototype.has.bind(this);
        this.set = YAMLMap.YAMLMap.prototype.set.bind(this);
        this.tag = _YAMLOMap.tag;
      }
      /**
       * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
       * but TypeScript won't allow widening the signature of a child method.
       */
      toJSON(_, ctx) {
        if (!ctx)
          return super.toJSON(_);
        const map = /* @__PURE__ */ new Map();
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const pair of this.items) {
          let key, value;
          if (identity.isPair(pair)) {
            key = toJS.toJS(pair.key, "", ctx);
            value = toJS.toJS(pair.value, key, ctx);
          } else {
            key = toJS.toJS(pair, "", ctx);
          }
          if (map.has(key))
            throw new Error("Ordered maps must not include duplicate keys");
          map.set(key, value);
        }
        return map;
      }
      static from(schema, iterable, ctx) {
        const pairs$1 = pairs.createPairs(schema, iterable, ctx);
        const omap2 = new this();
        omap2.items = pairs$1.items;
        return omap2;
      }
    };
    YAMLOMap.tag = "tag:yaml.org,2002:omap";
    var omap = {
      collection: "seq",
      identify: /* @__PURE__ */ __name((value) => value instanceof Map, "identify"),
      nodeClass: YAMLOMap,
      default: false,
      tag: "tag:yaml.org,2002:omap",
      resolve(seq, onError) {
        const pairs$1 = pairs.resolvePairs(seq, onError);
        const seenKeys = [];
        for (const { key } of pairs$1.items) {
          if (identity.isScalar(key)) {
            if (seenKeys.includes(key.value)) {
              onError(`Ordered maps must not include duplicate keys: ${key.value}`);
            } else {
              seenKeys.push(key.value);
            }
          }
        }
        return Object.assign(new YAMLOMap(), pairs$1);
      },
      createNode: /* @__PURE__ */ __name((schema, iterable, ctx) => YAMLOMap.from(schema, iterable, ctx), "createNode")
    };
    exports.YAMLOMap = YAMLOMap;
    exports.omap = omap;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/bool.js
var require_bool2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function boolStringify({ value, source }, ctx) {
      const boolObj = value ? trueTag : falseTag;
      if (source && boolObj.test.test(source))
        return source;
      return value ? ctx.options.trueStr : ctx.options.falseStr;
    }
    __name(boolStringify, "boolStringify");
    var trueTag = {
      identify: /* @__PURE__ */ __name((value) => value === true, "identify"),
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
      resolve: /* @__PURE__ */ __name(() => new Scalar.Scalar(true), "resolve"),
      stringify: boolStringify
    };
    var falseTag = {
      identify: /* @__PURE__ */ __name((value) => value === false, "identify"),
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
      resolve: /* @__PURE__ */ __name(() => new Scalar.Scalar(false), "resolve"),
      stringify: boolStringify
    };
    exports.falseTag = falseTag;
    exports.trueTag = trueTag;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/float.js
var require_float2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: /* @__PURE__ */ __name((str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY, "resolve"),
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
      resolve: /* @__PURE__ */ __name((str) => parseFloat(str.replace(/_/g, "")), "resolve"),
      stringify(node) {
        const num = Number(node.value);
        return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str.replace(/_/g, "")));
        const dot = str.indexOf(".");
        if (dot !== -1) {
          const f = str.substring(dot + 1).replace(/_/g, "");
          if (f[f.length - 1] === "0")
            node.minFractionDigits = f.length;
        }
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/int.js
var require_int2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = /* @__PURE__ */ __name((value) => typeof value === "bigint" || Number.isInteger(value), "intIdentify");
    function intResolve(str, offset, radix, { intAsBigInt }) {
      const sign = str[0];
      if (sign === "-" || sign === "+")
        offset += 1;
      str = str.substring(offset).replace(/_/g, "");
      if (intAsBigInt) {
        switch (radix) {
          case 2:
            str = `0b${str}`;
            break;
          case 8:
            str = `0o${str}`;
            break;
          case 16:
            str = `0x${str}`;
            break;
        }
        const n2 = BigInt(str);
        return sign === "-" ? BigInt(-1) * n2 : n2;
      }
      const n = parseInt(str, radix);
      return sign === "-" ? -1 * n : n;
    }
    __name(intResolve, "intResolve");
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value)) {
        const str = value.toString(radix);
        return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
      }
      return stringifyNumber.stringifyNumber(node);
    }
    __name(intStringify, "intStringify");
    var intBin = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "BIN",
      test: /^[-+]?0b[0-1_]+$/,
      resolve: /* @__PURE__ */ __name((str, _onError, opt) => intResolve(str, 2, 2, opt), "resolve"),
      stringify: /* @__PURE__ */ __name((node) => intStringify(node, 2, "0b"), "stringify")
    };
    var intOct = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^[-+]?0[0-7_]+$/,
      resolve: /* @__PURE__ */ __name((str, _onError, opt) => intResolve(str, 1, 8, opt), "resolve"),
      stringify: /* @__PURE__ */ __name((node) => intStringify(node, 8, "0"), "stringify")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9][0-9_]*$/,
      resolve: /* @__PURE__ */ __name((str, _onError, opt) => intResolve(str, 0, 10, opt), "resolve"),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^[-+]?0x[0-9a-fA-F_]+$/,
      resolve: /* @__PURE__ */ __name((str, _onError, opt) => intResolve(str, 2, 16, opt), "resolve"),
      stringify: /* @__PURE__ */ __name((node) => intStringify(node, 16, "0x"), "stringify")
    };
    exports.int = int;
    exports.intBin = intBin;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/set.js
var require_set = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/set.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSet = class _YAMLSet extends YAMLMap.YAMLMap {
      static {
        __name(this, "YAMLSet");
      }
      constructor(schema) {
        super(schema);
        this.tag = _YAMLSet.tag;
      }
      add(key) {
        let pair;
        if (identity.isPair(key))
          pair = key;
        else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
          pair = new Pair.Pair(key.key, null);
        else
          pair = new Pair.Pair(key, null);
        const prev = YAMLMap.findPair(this.items, pair.key);
        if (!prev)
          this.items.push(pair);
      }
      /**
       * If `keepPair` is `true`, returns the Pair matching `key`.
       * Otherwise, returns the value of that Pair's key.
       */
      get(key, keepPair) {
        const pair = YAMLMap.findPair(this.items, key);
        return !keepPair && identity.isPair(pair) ? identity.isScalar(pair.key) ? pair.key.value : pair.key : pair;
      }
      set(key, value) {
        if (typeof value !== "boolean")
          throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
        const prev = YAMLMap.findPair(this.items, key);
        if (prev && !value) {
          this.items.splice(this.items.indexOf(prev), 1);
        } else if (!prev && value) {
          this.items.push(new Pair.Pair(key));
        }
      }
      toJSON(_, ctx) {
        return super.toJSON(_, ctx, Set);
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        if (this.hasAllNullValues(true))
          return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
        else
          throw new Error("Set items must all have null values");
      }
      static from(schema, iterable, ctx) {
        const { replacer } = ctx;
        const set2 = new this(schema);
        if (iterable && Symbol.iterator in Object(iterable))
          for (let value of iterable) {
            if (typeof replacer === "function")
              value = replacer.call(iterable, value, value);
            set2.items.push(Pair.createPair(value, null, ctx));
          }
        return set2;
      }
    };
    YAMLSet.tag = "tag:yaml.org,2002:set";
    var set = {
      collection: "map",
      identify: /* @__PURE__ */ __name((value) => value instanceof Set, "identify"),
      nodeClass: YAMLSet,
      default: false,
      tag: "tag:yaml.org,2002:set",
      createNode: /* @__PURE__ */ __name((schema, iterable, ctx) => YAMLSet.from(schema, iterable, ctx), "createNode"),
      resolve(map, onError) {
        if (identity.isMap(map)) {
          if (map.hasAllNullValues(true))
            return Object.assign(new YAMLSet(), map);
          else
            onError("Set items must all have null values");
        } else
          onError("Expected a mapping for this tag");
        return map;
      }
    };
    exports.YAMLSet = YAMLSet;
    exports.set = set;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/timestamp.js
var require_timestamp = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/timestamp.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    function parseSexagesimal(str, asBigInt) {
      const sign = str[0];
      const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
      const num = /* @__PURE__ */ __name((n) => asBigInt ? BigInt(n) : Number(n), "num");
      const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
      return sign === "-" ? num(-1) * res : res;
    }
    __name(parseSexagesimal, "parseSexagesimal");
    function stringifySexagesimal(node) {
      let { value } = node;
      let num = /* @__PURE__ */ __name((n) => n, "num");
      if (typeof value === "bigint")
        num = /* @__PURE__ */ __name((n) => BigInt(n), "num");
      else if (isNaN(value) || !isFinite(value))
        return stringifyNumber.stringifyNumber(node);
      let sign = "";
      if (value < 0) {
        sign = "-";
        value *= num(-1);
      }
      const _60 = num(60);
      const parts = [value % _60];
      if (value < 60) {
        parts.unshift(0);
      } else {
        value = (value - parts[0]) / _60;
        parts.unshift(value % _60);
        if (value >= 60) {
          value = (value - parts[0]) / _60;
          parts.unshift(value);
        }
      }
      return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
    }
    __name(stringifySexagesimal, "stringifySexagesimal");
    var intTime = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "bigint" || Number.isInteger(value), "identify"),
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
      resolve: /* @__PURE__ */ __name((str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt), "resolve"),
      stringify: stringifySexagesimal
    };
    var floatTime = {
      identify: /* @__PURE__ */ __name((value) => typeof value === "number", "identify"),
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
      resolve: /* @__PURE__ */ __name((str) => parseSexagesimal(str, false), "resolve"),
      stringify: stringifySexagesimal
    };
    var timestamp = {
      identify: /* @__PURE__ */ __name((value) => value instanceof Date, "identify"),
      default: true,
      tag: "tag:yaml.org,2002:timestamp",
      // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
      // may be omitted altogether, resulting in a date format. In such a case, the time part is
      // assumed to be 00:00:00Z (start of day, UTC).
      test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
      resolve(str) {
        const match = str.match(timestamp.test);
        if (!match)
          throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
        const [, year, month, day, hour, minute, second] = match.map(Number);
        const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
        let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
        const tz = match[8];
        if (tz && tz !== "Z") {
          let d = parseSexagesimal(tz, false);
          if (Math.abs(d) < 30)
            d *= 60;
          date -= 6e4 * d;
        }
        return new Date(date);
      },
      stringify: /* @__PURE__ */ __name(({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? "", "stringify")
    };
    exports.floatTime = floatTime;
    exports.intTime = intTime;
    exports.timestamp = timestamp;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/schema.js
var require_schema3 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var binary = require_binary();
    var bool = require_bool2();
    var float = require_float2();
    var int = require_int2();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var set = require_set();
    var timestamp = require_timestamp();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool.trueTag,
      bool.falseTag,
      int.intBin,
      int.intOct,
      int.int,
      int.intHex,
      float.floatNaN,
      float.floatExp,
      float.float,
      binary.binary,
      merge.merge,
      omap.omap,
      pairs.pairs,
      set.set,
      timestamp.intTime,
      timestamp.floatTime,
      timestamp.timestamp
    ];
    exports.schema = schema;
  }
});

// node_modules/yaml/dist/schema/tags.js
var require_tags = __commonJS({
  "node_modules/yaml/dist/schema/tags.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool = require_bool();
    var float = require_float();
    var int = require_int();
    var schema = require_schema();
    var schema$1 = require_schema2();
    var binary = require_binary();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var schema$2 = require_schema3();
    var set = require_set();
    var timestamp = require_timestamp();
    var schemas = /* @__PURE__ */ new Map([
      ["core", schema.schema],
      ["failsafe", [map.map, seq.seq, string.string]],
      ["json", schema$1.schema],
      ["yaml11", schema$2.schema],
      ["yaml-1.1", schema$2.schema]
    ]);
    var tagsByName = {
      binary: binary.binary,
      bool: bool.boolTag,
      float: float.float,
      floatExp: float.floatExp,
      floatNaN: float.floatNaN,
      floatTime: timestamp.floatTime,
      int: int.int,
      intHex: int.intHex,
      intOct: int.intOct,
      intTime: timestamp.intTime,
      map: map.map,
      merge: merge.merge,
      null: _null.nullTag,
      omap: omap.omap,
      pairs: pairs.pairs,
      seq: seq.seq,
      set: set.set,
      timestamp: timestamp.timestamp
    };
    var coreKnownTags = {
      "tag:yaml.org,2002:binary": binary.binary,
      "tag:yaml.org,2002:merge": merge.merge,
      "tag:yaml.org,2002:omap": omap.omap,
      "tag:yaml.org,2002:pairs": pairs.pairs,
      "tag:yaml.org,2002:set": set.set,
      "tag:yaml.org,2002:timestamp": timestamp.timestamp
    };
    function getTags(customTags, schemaName, addMergeTag) {
      const schemaTags = schemas.get(schemaName);
      if (schemaTags && !customTags) {
        return addMergeTag && !schemaTags.includes(merge.merge) ? schemaTags.concat(merge.merge) : schemaTags.slice();
      }
      let tags = schemaTags;
      if (!tags) {
        if (Array.isArray(customTags))
          tags = [];
        else {
          const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
        }
      }
      if (Array.isArray(customTags)) {
        for (const tag of customTags)
          tags = tags.concat(tag);
      } else if (typeof customTags === "function") {
        tags = customTags(tags.slice());
      }
      if (addMergeTag)
        tags = tags.concat(merge.merge);
      return tags.reduce((tags2, tag) => {
        const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
        if (!tagObj) {
          const tagName = JSON.stringify(tag);
          const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
        }
        if (!tags2.includes(tagObj))
          tags2.push(tagObj);
        return tags2;
      }, []);
    }
    __name(getTags, "getTags");
    exports.coreKnownTags = coreKnownTags;
    exports.getTags = getTags;
  }
});

// node_modules/yaml/dist/schema/Schema.js
var require_Schema = __commonJS({
  "node_modules/yaml/dist/schema/Schema.js"(exports) {
    "use strict";
    var identity = require_identity();
    var map = require_map();
    var seq = require_seq();
    var string = require_string();
    var tags = require_tags();
    var sortMapEntriesByKey = /* @__PURE__ */ __name((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0, "sortMapEntriesByKey");
    var Schema = class _Schema {
      static {
        __name(this, "Schema");
      }
      constructor({ compat, customTags, merge, resolveKnownTags, schema, sortMapEntries, toStringDefaults }) {
        this.compat = Array.isArray(compat) ? tags.getTags(compat, "compat") : compat ? tags.getTags(null, compat) : null;
        this.name = typeof schema === "string" && schema || "core";
        this.knownTags = resolveKnownTags ? tags.coreKnownTags : {};
        this.tags = tags.getTags(customTags, this.name, merge);
        this.toStringOptions = toStringDefaults ?? null;
        Object.defineProperty(this, identity.MAP, { value: map.map });
        Object.defineProperty(this, identity.SCALAR, { value: string.string });
        Object.defineProperty(this, identity.SEQ, { value: seq.seq });
        this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
      }
      clone() {
        const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
        copy.tags = this.tags.slice();
        return copy;
      }
    };
    exports.Schema = Schema;
  }
});

// node_modules/yaml/dist/stringify/stringifyDocument.js
var require_stringifyDocument = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyDocument.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyDocument(doc, options) {
      const lines = [];
      let hasDirectives = options.directives === true;
      if (options.directives !== false && doc.directives) {
        const dir = doc.directives.toString(doc);
        if (dir) {
          lines.push(dir);
          hasDirectives = true;
        } else if (doc.directives.docStart)
          hasDirectives = true;
      }
      if (hasDirectives)
        lines.push("---");
      const ctx = stringify.createStringifyContext(doc, options);
      const { commentString } = ctx.options;
      if (doc.commentBefore) {
        if (lines.length !== 1)
          lines.unshift("");
        const cs = commentString(doc.commentBefore);
        lines.unshift(stringifyComment.indentComment(cs, ""));
      }
      let chompKeep = false;
      let contentComment = null;
      if (doc.contents) {
        if (identity.isNode(doc.contents)) {
          if (doc.contents.spaceBefore && hasDirectives)
            lines.push("");
          if (doc.contents.commentBefore) {
            const cs = commentString(doc.contents.commentBefore);
            lines.push(stringifyComment.indentComment(cs, ""));
          }
          ctx.forceBlockIndent = !!doc.comment;
          contentComment = doc.contents.comment;
        }
        const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
        let body = stringify.stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
        if (contentComment)
          body += stringifyComment.lineComment(body, "", commentString(contentComment));
        if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
          lines[lines.length - 1] = `--- ${body}`;
        } else
          lines.push(body);
      } else {
        lines.push(stringify.stringify(doc.contents, ctx));
      }
      if (doc.directives?.docEnd) {
        if (doc.comment) {
          const cs = commentString(doc.comment);
          if (cs.includes("\n")) {
            lines.push("...");
            lines.push(stringifyComment.indentComment(cs, ""));
          } else {
            lines.push(`... ${cs}`);
          }
        } else {
          lines.push("...");
        }
      } else {
        let dc = doc.comment;
        if (dc && chompKeep)
          dc = dc.replace(/^\n+/, "");
        if (dc) {
          if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
            lines.push("");
          lines.push(stringifyComment.indentComment(commentString(dc), ""));
        }
      }
      return lines.join("\n") + "\n";
    }
    __name(stringifyDocument, "stringifyDocument");
    exports.stringifyDocument = stringifyDocument;
  }
});

// node_modules/yaml/dist/doc/Document.js
var require_Document = __commonJS({
  "node_modules/yaml/dist/doc/Document.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var toJS = require_toJS();
    var Schema = require_Schema();
    var stringifyDocument = require_stringifyDocument();
    var anchors = require_anchors();
    var applyReviver = require_applyReviver();
    var createNode = require_createNode();
    var directives = require_directives();
    var Document = class _Document {
      static {
        __name(this, "Document");
      }
      constructor(value, replacer, options) {
        this.commentBefore = null;
        this.comment = null;
        this.errors = [];
        this.warnings = [];
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.DOC });
        let _replacer = null;
        if (typeof replacer === "function" || Array.isArray(replacer)) {
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const opt = Object.assign({
          intAsBigInt: false,
          keepSourceTokens: false,
          logLevel: "warn",
          prettyErrors: true,
          strict: true,
          stringKeys: false,
          uniqueKeys: true,
          version: "1.2"
        }, options);
        this.options = opt;
        let { version } = opt;
        if (options?._directives) {
          this.directives = options._directives.atDocument();
          if (this.directives.yaml.explicit)
            version = this.directives.yaml.version;
        } else
          this.directives = new directives.Directives({ version });
        this.setSchema(version, options);
        this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
      }
      /**
       * Create a deep copy of this Document and its contents.
       *
       * Custom Node values that inherit from `Object` still refer to their original instances.
       */
      clone() {
        const copy = Object.create(_Document.prototype, {
          [identity.NODE_TYPE]: { value: identity.DOC }
        });
        copy.commentBefore = this.commentBefore;
        copy.comment = this.comment;
        copy.errors = this.errors.slice();
        copy.warnings = this.warnings.slice();
        copy.options = Object.assign({}, this.options);
        if (this.directives)
          copy.directives = this.directives.clone();
        copy.schema = this.schema.clone();
        copy.contents = identity.isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** Adds a value to the document. */
      add(value) {
        if (assertCollection(this.contents))
          this.contents.add(value);
      }
      /** Adds a value to the document. */
      addIn(path3, value) {
        if (assertCollection(this.contents))
          this.contents.addIn(path3, value);
      }
      /**
       * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
       *
       * If `node` already has an anchor, `name` is ignored.
       * Otherwise, the `node.anchor` value will be set to `name`,
       * or if an anchor with that name is already present in the document,
       * `name` will be used as a prefix for a new unique anchor.
       * If `name` is undefined, the generated anchor will use 'a' as a prefix.
       */
      createAlias(node, name) {
        if (!node.anchor) {
          const prev = anchors.anchorNames(this);
          node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          !name || prev.has(name) ? anchors.findNewAnchor(name || "a", prev) : name;
        }
        return new Alias.Alias(node.anchor);
      }
      createNode(value, replacer, options) {
        let _replacer = void 0;
        if (typeof replacer === "function") {
          value = replacer.call({ "": value }, "", value);
          _replacer = replacer;
        } else if (Array.isArray(replacer)) {
          const keyToStr = /* @__PURE__ */ __name((v) => typeof v === "number" || v instanceof String || v instanceof Number, "keyToStr");
          const asStr = replacer.filter(keyToStr).map(String);
          if (asStr.length > 0)
            replacer = replacer.concat(asStr);
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
        const { onAnchor, setAnchors, sourceObjects } = anchors.createNodeAnchors(
          this,
          // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          anchorPrefix || "a"
        );
        const ctx = {
          aliasDuplicateObjects: aliasDuplicateObjects ?? true,
          keepUndefined: keepUndefined ?? false,
          onAnchor,
          onTagObj,
          replacer: _replacer,
          schema: this.schema,
          sourceObjects
        };
        const node = createNode.createNode(value, tag, ctx);
        if (flow && identity.isCollection(node))
          node.flow = true;
        setAnchors();
        return node;
      }
      /**
       * Convert a key and a value into a `Pair` using the current schema,
       * recursively wrapping all values as `Scalar` or `Collection` nodes.
       */
      createPair(key, value, options = {}) {
        const k = this.createNode(key, null, options);
        const v = this.createNode(value, null, options);
        return new Pair.Pair(k, v);
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        return assertCollection(this.contents) ? this.contents.delete(key) : false;
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path3) {
        if (Collection.isEmptyPath(path3)) {
          if (this.contents == null)
            return false;
          this.contents = null;
          return true;
        }
        return assertCollection(this.contents) ? this.contents.deleteIn(path3) : false;
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      get(key, keepScalar) {
        return identity.isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
      }
      /**
       * Returns item at `path`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path3, keepScalar) {
        if (Collection.isEmptyPath(path3))
          return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
        return identity.isCollection(this.contents) ? this.contents.getIn(path3, keepScalar) : void 0;
      }
      /**
       * Checks if the document includes a value with the key `key`.
       */
      has(key) {
        return identity.isCollection(this.contents) ? this.contents.has(key) : false;
      }
      /**
       * Checks if the document includes a value at `path`.
       */
      hasIn(path3) {
        if (Collection.isEmptyPath(path3))
          return this.contents !== void 0;
        return identity.isCollection(this.contents) ? this.contents.hasIn(path3) : false;
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      set(key, value) {
        if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, [key], value);
        } else if (assertCollection(this.contents)) {
          this.contents.set(key, value);
        }
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path3, value) {
        if (Collection.isEmptyPath(path3)) {
          this.contents = value;
        } else if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, Array.from(path3), value);
        } else if (assertCollection(this.contents)) {
          this.contents.setIn(path3, value);
        }
      }
      /**
       * Change the YAML version and schema used by the document.
       * A `null` version disables support for directives, explicit tags, anchors, and aliases.
       * It also requires the `schema` option to be given as a `Schema` instance value.
       *
       * Overrides all previously set schema options.
       */
      setSchema(version, options = {}) {
        if (typeof version === "number")
          version = String(version);
        let opt;
        switch (version) {
          case "1.1":
            if (this.directives)
              this.directives.yaml.version = "1.1";
            else
              this.directives = new directives.Directives({ version: "1.1" });
            opt = { resolveKnownTags: false, schema: "yaml-1.1" };
            break;
          case "1.2":
          case "next":
            if (this.directives)
              this.directives.yaml.version = version;
            else
              this.directives = new directives.Directives({ version });
            opt = { resolveKnownTags: true, schema: "core" };
            break;
          case null:
            if (this.directives)
              delete this.directives;
            opt = null;
            break;
          default: {
            const sv = JSON.stringify(version);
            throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
          }
        }
        if (options.schema instanceof Object)
          this.schema = options.schema;
        else if (opt)
          this.schema = new Schema.Schema(Object.assign(opt, options));
        else
          throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
      }
      // json & jsonArg are only used from toJSON()
      toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc: this,
          keep: !json,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this.contents, jsonArg ?? "", ctx);
        if (typeof onAnchor === "function")
          for (const { count, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
      /**
       * A JSON representation of the document `contents`.
       *
       * @param jsonArg Used by `JSON.stringify` to indicate the array index or
       *   property name.
       */
      toJSON(jsonArg, onAnchor) {
        return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
      }
      /** A YAML representation of the document. */
      toString(options = {}) {
        if (this.errors.length > 0)
          throw new Error("Document with errors cannot be stringified");
        if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
          const s = JSON.stringify(options.indent);
          throw new Error(`"indent" option must be a positive integer, not ${s}`);
        }
        return stringifyDocument.stringifyDocument(this, options);
      }
    };
    function assertCollection(contents) {
      if (identity.isCollection(contents))
        return true;
      throw new Error("Expected a YAML collection as document contents");
    }
    __name(assertCollection, "assertCollection");
    exports.Document = Document;
  }
});

// node_modules/yaml/dist/errors.js
var require_errors = __commonJS({
  "node_modules/yaml/dist/errors.js"(exports) {
    "use strict";
    var YAMLError = class extends Error {
      static {
        __name(this, "YAMLError");
      }
      constructor(name, pos, code, message) {
        super();
        this.name = name;
        this.code = code;
        this.message = message;
        this.pos = pos;
      }
    };
    var YAMLParseError = class extends YAMLError {
      static {
        __name(this, "YAMLParseError");
      }
      constructor(pos, code, message) {
        super("YAMLParseError", pos, code, message);
      }
    };
    var YAMLWarning = class extends YAMLError {
      static {
        __name(this, "YAMLWarning");
      }
      constructor(pos, code, message) {
        super("YAMLWarning", pos, code, message);
      }
    };
    var prettifyError = /* @__PURE__ */ __name((src, lc) => (error) => {
      if (error.pos[0] === -1)
        return;
      error.linePos = error.pos.map((pos) => lc.linePos(pos));
      const { line, col } = error.linePos[0];
      error.message += ` at line ${line}, column ${col}`;
      let ci = col - 1;
      let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
      if (ci >= 60 && lineStr.length > 80) {
        const trimStart = Math.min(ci - 39, lineStr.length - 79);
        lineStr = "\u2026" + lineStr.substring(trimStart);
        ci -= trimStart - 1;
      }
      if (lineStr.length > 80)
        lineStr = lineStr.substring(0, 79) + "\u2026";
      if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
        let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
        if (prev.length > 80)
          prev = prev.substring(0, 79) + "\u2026\n";
        lineStr = prev + lineStr;
      }
      if (/[^ ]/.test(lineStr)) {
        let count = 1;
        const end = error.linePos[1];
        if (end?.line === line && end.col > col) {
          count = Math.max(1, Math.min(end.col - col, 80 - ci));
        }
        const pointer = " ".repeat(ci) + "^".repeat(count);
        error.message += `:

${lineStr}
${pointer}
`;
      }
    }, "prettifyError");
    exports.YAMLError = YAMLError;
    exports.YAMLParseError = YAMLParseError;
    exports.YAMLWarning = YAMLWarning;
    exports.prettifyError = prettifyError;
  }
});

// node_modules/yaml/dist/compose/resolve-props.js
var require_resolve_props = __commonJS({
  "node_modules/yaml/dist/compose/resolve-props.js"(exports) {
    "use strict";
    function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
      let spaceBefore = false;
      let atNewline = startOnNewline;
      let hasSpace = startOnNewline;
      let comment = "";
      let commentSep = "";
      let hasNewline = false;
      let reqSpace = false;
      let tab = null;
      let anchor = null;
      let tag = null;
      let newlineAfterProp = null;
      let comma = null;
      let found = null;
      let start = null;
      for (const token of tokens) {
        if (reqSpace) {
          if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
            onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
          reqSpace = false;
        }
        if (tab) {
          if (atNewline && token.type !== "comment" && token.type !== "newline") {
            onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
          }
          tab = null;
        }
        switch (token.type) {
          case "space":
            if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
              tab = token;
            }
            hasSpace = true;
            break;
          case "comment": {
            if (!hasSpace)
              onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = token.source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += commentSep + cb;
            commentSep = "";
            atNewline = false;
            break;
          }
          case "newline":
            if (atNewline) {
              if (comment)
                comment += token.source;
              else if (!found || indicator !== "seq-item-ind")
                spaceBefore = true;
            } else
              commentSep += token.source;
            atNewline = true;
            hasNewline = true;
            if (anchor || tag)
              newlineAfterProp = token;
            hasSpace = true;
            break;
          case "anchor":
            if (anchor)
              onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
            if (token.source.endsWith(":"))
              onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
            anchor = token;
            start ?? (start = token.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          case "tag": {
            if (tag)
              onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
            tag = token;
            start ?? (start = token.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          }
          case indicator:
            if (anchor || tag)
              onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
            if (found)
              onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
            found = token;
            atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
            hasSpace = false;
            break;
          case "comma":
            if (flow) {
              if (comma)
                onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
              comma = token;
              atNewline = false;
              hasSpace = false;
              break;
            }
          // else fallthrough
          default:
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
            atNewline = false;
            hasSpace = false;
        }
      }
      const last = tokens[tokens.length - 1];
      const end = last ? last.offset + last.source.length : offset;
      if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
        onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
      }
      if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
        onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
      return {
        comma,
        found,
        spaceBefore,
        comment,
        hasNewline,
        anchor,
        tag,
        newlineAfterProp,
        end,
        start: start ?? end
      };
    }
    __name(resolveProps, "resolveProps");
    exports.resolveProps = resolveProps;
  }
});

// node_modules/yaml/dist/compose/util-contains-newline.js
var require_util_contains_newline = __commonJS({
  "node_modules/yaml/dist/compose/util-contains-newline.js"(exports) {
    "use strict";
    function containsNewline(key) {
      if (!key)
        return null;
      switch (key.type) {
        case "alias":
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          if (key.source.includes("\n"))
            return true;
          if (key.end) {
            for (const st of key.end)
              if (st.type === "newline")
                return true;
          }
          return false;
        case "flow-collection":
          for (const it of key.items) {
            for (const st of it.start)
              if (st.type === "newline")
                return true;
            if (it.sep) {
              for (const st of it.sep)
                if (st.type === "newline")
                  return true;
            }
            if (containsNewline(it.key) || containsNewline(it.value))
              return true;
          }
          return false;
        default:
          return true;
      }
    }
    __name(containsNewline, "containsNewline");
    exports.containsNewline = containsNewline;
  }
});

// node_modules/yaml/dist/compose/util-flow-indent-check.js
var require_util_flow_indent_check = __commonJS({
  "node_modules/yaml/dist/compose/util-flow-indent-check.js"(exports) {
    "use strict";
    var utilContainsNewline = require_util_contains_newline();
    function flowIndentCheck(indent, fc, onError) {
      if (fc?.type === "flow-collection") {
        const end = fc.end[0];
        if (end.indent === indent && (end.source === "]" || end.source === "}") && utilContainsNewline.containsNewline(fc)) {
          const msg = "Flow end indicator should be more indented than parent";
          onError(end, "BAD_INDENT", msg, true);
        }
      }
    }
    __name(flowIndentCheck, "flowIndentCheck");
    exports.flowIndentCheck = flowIndentCheck;
  }
});

// node_modules/yaml/dist/compose/util-map-includes.js
var require_util_map_includes = __commonJS({
  "node_modules/yaml/dist/compose/util-map-includes.js"(exports) {
    "use strict";
    var identity = require_identity();
    function mapIncludes(ctx, items, search) {
      const { uniqueKeys } = ctx.options;
      if (uniqueKeys === false)
        return false;
      const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity.isScalar(a) && identity.isScalar(b) && a.value === b.value;
      return items.some((pair) => isEqual(pair.key, search));
    }
    __name(mapIncludes, "mapIncludes");
    exports.mapIncludes = mapIncludes;
  }
});

// node_modules/yaml/dist/compose/resolve-block-map.js
var require_resolve_block_map = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-map.js"(exports) {
    "use strict";
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    var utilMapIncludes = require_util_map_includes();
    var startColMsg = "All mapping items must start at the same column";
    function resolveBlockMap({ composeNode, composeEmptyNode }, ctx, bm, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLMap.YAMLMap;
      const map = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      let offset = bm.offset;
      let commentEnd = null;
      for (const collItem of bm.items) {
        const { start, key, sep, value } = collItem;
        const keyProps = resolveProps.resolveProps(start, {
          indicator: "explicit-key-ind",
          next: key ?? sep?.[0],
          offset,
          onError,
          parentIndent: bm.indent,
          startOnNewline: true
        });
        const implicitKey = !keyProps.found;
        if (implicitKey) {
          if (key) {
            if (key.type === "block-seq")
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
            else if ("indent" in key && key.indent !== bm.indent)
              onError(offset, "BAD_INDENT", startColMsg);
          }
          if (!keyProps.anchor && !keyProps.tag && !sep) {
            commentEnd = keyProps.end;
            if (keyProps.comment) {
              if (map.comment)
                map.comment += "\n" + keyProps.comment;
              else
                map.comment = keyProps.comment;
            }
            continue;
          }
          if (keyProps.newlineAfterProp || utilContainsNewline.containsNewline(key)) {
            onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
          }
        } else if (keyProps.found?.indent !== bm.indent) {
          onError(offset, "BAD_INDENT", startColMsg);
        }
        ctx.atKey = true;
        const keyStart = keyProps.end;
        const keyNode = key ? composeNode(ctx, key, keyProps, onError) : composeEmptyNode(ctx, keyStart, start, null, keyProps, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bm.indent, key, onError);
        ctx.atKey = false;
        if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
          onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
        const valueProps = resolveProps.resolveProps(sep ?? [], {
          indicator: "map-value-ind",
          next: value,
          offset: keyNode.range[2],
          onError,
          parentIndent: bm.indent,
          startOnNewline: !key || key.type === "block-scalar"
        });
        offset = valueProps.end;
        if (valueProps.found) {
          if (implicitKey) {
            if (value?.type === "block-map" && !valueProps.hasNewline)
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
            if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
              onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : composeEmptyNode(ctx, offset, sep, null, valueProps, onError);
          if (ctx.schema.compat)
            utilFlowIndentCheck.flowIndentCheck(bm.indent, value, onError);
          offset = valueNode.range[2];
          const pair = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          map.items.push(pair);
        } else {
          if (implicitKey)
            onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
          if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair = new Pair.Pair(keyNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          map.items.push(pair);
        }
      }
      if (commentEnd && commentEnd < offset)
        onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
      map.range = [bm.offset, offset, commentEnd ?? offset];
      return map;
    }
    __name(resolveBlockMap, "resolveBlockMap");
    exports.resolveBlockMap = resolveBlockMap;
  }
});

// node_modules/yaml/dist/compose/resolve-block-seq.js
var require_resolve_block_seq = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-seq.js"(exports) {
    "use strict";
    var YAMLSeq = require_YAMLSeq();
    var resolveProps = require_resolve_props();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    function resolveBlockSeq({ composeNode, composeEmptyNode }, ctx, bs, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLSeq.YAMLSeq;
      const seq = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = bs.offset;
      let commentEnd = null;
      for (const { start, value } of bs.items) {
        const props = resolveProps.resolveProps(start, {
          indicator: "seq-item-ind",
          next: value,
          offset,
          onError,
          parentIndent: bs.indent,
          startOnNewline: true
        });
        if (!props.found) {
          if (props.anchor || props.tag || value) {
            if (value?.type === "block-seq")
              onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
            else
              onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
          } else {
            commentEnd = props.end;
            if (props.comment)
              seq.comment = props.comment;
            continue;
          }
        }
        const node = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bs.indent, value, onError);
        offset = node.range[2];
        seq.items.push(node);
      }
      seq.range = [bs.offset, offset, commentEnd ?? offset];
      return seq;
    }
    __name(resolveBlockSeq, "resolveBlockSeq");
    exports.resolveBlockSeq = resolveBlockSeq;
  }
});

// node_modules/yaml/dist/compose/resolve-end.js
var require_resolve_end = __commonJS({
  "node_modules/yaml/dist/compose/resolve-end.js"(exports) {
    "use strict";
    function resolveEnd(end, offset, reqSpace, onError) {
      let comment = "";
      if (end) {
        let hasSpace = false;
        let sep = "";
        for (const token of end) {
          const { source, type } = token;
          switch (type) {
            case "space":
              hasSpace = true;
              break;
            case "comment": {
              if (reqSpace && !hasSpace)
                onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
              const cb = source.substring(1) || " ";
              if (!comment)
                comment = cb;
              else
                comment += sep + cb;
              sep = "";
              break;
            }
            case "newline":
              if (comment)
                sep += source;
              hasSpace = true;
              break;
            default:
              onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
          }
          offset += source.length;
        }
      }
      return { comment, offset };
    }
    __name(resolveEnd, "resolveEnd");
    exports.resolveEnd = resolveEnd;
  }
});

// node_modules/yaml/dist/compose/resolve-flow-collection.js
var require_resolve_flow_collection = __commonJS({
  "node_modules/yaml/dist/compose/resolve-flow-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilMapIncludes = require_util_map_includes();
    var blockMsg = "Block collections are not allowed within flow collections";
    var isBlock = /* @__PURE__ */ __name((token) => token && (token.type === "block-map" || token.type === "block-seq"), "isBlock");
    function resolveFlowCollection({ composeNode, composeEmptyNode }, ctx, fc, onError, tag) {
      const isMap2 = fc.start.source === "{";
      const fcName = isMap2 ? "flow map" : "flow sequence";
      const NodeClass = tag?.nodeClass ?? (isMap2 ? YAMLMap.YAMLMap : YAMLSeq.YAMLSeq);
      const coll = new NodeClass(ctx.schema);
      coll.flow = true;
      const atRoot = ctx.atRoot;
      if (atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = fc.offset + fc.start.source.length;
      for (let i = 0; i < fc.items.length; ++i) {
        const collItem = fc.items[i];
        const { start, key, sep, value } = collItem;
        const props = resolveProps.resolveProps(start, {
          flow: fcName,
          indicator: "explicit-key-ind",
          next: key ?? sep?.[0],
          offset,
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (!props.found) {
          if (!props.anchor && !props.tag && !sep && !value) {
            if (i === 0 && props.comma)
              onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
            else if (i < fc.items.length - 1)
              onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
            if (props.comment) {
              if (coll.comment)
                coll.comment += "\n" + props.comment;
              else
                coll.comment = props.comment;
            }
            offset = props.end;
            continue;
          }
          if (!isMap2 && ctx.options.strict && utilContainsNewline.containsNewline(key))
            onError(
              key,
              // checked by containsNewline()
              "MULTILINE_IMPLICIT_KEY",
              "Implicit keys of flow sequence pairs need to be on a single line"
            );
        }
        if (i === 0) {
          if (props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
        } else {
          if (!props.comma)
            onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
          if (props.comment) {
            let prevItemComment = "";
            loop: for (const st of start) {
              switch (st.type) {
                case "comma":
                case "space":
                  break;
                case "comment":
                  prevItemComment = st.source.substring(1);
                  break loop;
                default:
                  break loop;
              }
            }
            if (prevItemComment) {
              let prev = coll.items[coll.items.length - 1];
              if (identity.isPair(prev))
                prev = prev.value ?? prev.key;
              if (prev.comment)
                prev.comment += "\n" + prevItemComment;
              else
                prev.comment = prevItemComment;
              props.comment = props.comment.substring(prevItemComment.length + 1);
            }
          }
        }
        if (!isMap2 && !sep && !props.found) {
          const valueNode = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, sep, null, props, onError);
          coll.items.push(valueNode);
          offset = valueNode.range[2];
          if (isBlock(value))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else {
          ctx.atKey = true;
          const keyStart = props.end;
          const keyNode = key ? composeNode(ctx, key, props, onError) : composeEmptyNode(ctx, keyStart, start, null, props, onError);
          if (isBlock(key))
            onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
          ctx.atKey = false;
          const valueProps = resolveProps.resolveProps(sep ?? [], {
            flow: fcName,
            indicator: "map-value-ind",
            next: value,
            offset: keyNode.range[2],
            onError,
            parentIndent: fc.indent,
            startOnNewline: false
          });
          if (valueProps.found) {
            if (!isMap2 && !props.found && ctx.options.strict) {
              if (sep)
                for (const st of sep) {
                  if (st === valueProps.found)
                    break;
                  if (st.type === "newline") {
                    onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                    break;
                  }
                }
              if (props.start < valueProps.found.offset - 1024)
                onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
            }
          } else if (value) {
            if ("source" in value && value.source?.[0] === ":")
              onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
            else
              onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep, null, valueProps, onError) : null;
          if (valueNode) {
            if (isBlock(value))
              onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
          } else if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          if (isMap2) {
            const map = coll;
            if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
              onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
            map.items.push(pair);
          } else {
            const map = new YAMLMap.YAMLMap(ctx.schema);
            map.flow = true;
            map.items.push(pair);
            const endRange = (valueNode ?? keyNode).range;
            map.range = [keyNode.range[0], endRange[1], endRange[2]];
            coll.items.push(map);
          }
          offset = valueNode ? valueNode.range[2] : valueProps.end;
        }
      }
      const expectedEnd = isMap2 ? "}" : "]";
      const [ce, ...ee] = fc.end;
      let cePos = offset;
      if (ce?.source === expectedEnd)
        cePos = ce.offset + ce.source.length;
      else {
        const name = fcName[0].toUpperCase() + fcName.substring(1);
        const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
        onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
        if (ce && ce.source.length !== 1)
          ee.unshift(ce);
      }
      if (ee.length > 0) {
        const end = resolveEnd.resolveEnd(ee, cePos, ctx.options.strict, onError);
        if (end.comment) {
          if (coll.comment)
            coll.comment += "\n" + end.comment;
          else
            coll.comment = end.comment;
        }
        coll.range = [fc.offset, cePos, end.offset];
      } else {
        coll.range = [fc.offset, cePos, cePos];
      }
      return coll;
    }
    __name(resolveFlowCollection, "resolveFlowCollection");
    exports.resolveFlowCollection = resolveFlowCollection;
  }
});

// node_modules/yaml/dist/compose/compose-collection.js
var require_compose_collection = __commonJS({
  "node_modules/yaml/dist/compose/compose-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveBlockMap = require_resolve_block_map();
    var resolveBlockSeq = require_resolve_block_seq();
    var resolveFlowCollection = require_resolve_flow_collection();
    function resolveCollection(CN, ctx, token, onError, tagName, tag) {
      const coll = token.type === "block-map" ? resolveBlockMap.resolveBlockMap(CN, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq.resolveBlockSeq(CN, ctx, token, onError, tag) : resolveFlowCollection.resolveFlowCollection(CN, ctx, token, onError, tag);
      const Coll = coll.constructor;
      if (tagName === "!" || tagName === Coll.tagName) {
        coll.tag = Coll.tagName;
        return coll;
      }
      if (tagName)
        coll.tag = tagName;
      return coll;
    }
    __name(resolveCollection, "resolveCollection");
    function composeCollection(CN, ctx, token, props, onError) {
      const tagToken = props.tag;
      const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
      if (token.type === "block-seq") {
        const { anchor, newlineAfterProp: nl } = props;
        const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
        if (lastProp && (!nl || nl.offset < lastProp.offset)) {
          const message = "Missing newline after block sequence props";
          onError(lastProp, "MISSING_CHAR", message);
        }
      }
      const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
      if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.YAMLSeq.tagName && expType === "seq") {
        return resolveCollection(CN, ctx, token, onError, tagName);
      }
      let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
      if (!tag) {
        const kt = ctx.schema.knownTags[tagName];
        if (kt?.collection === expType) {
          ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
          tag = kt;
        } else {
          if (kt) {
            onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
          } else {
            onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
          }
          return resolveCollection(CN, ctx, token, onError, tagName);
        }
      }
      const coll = resolveCollection(CN, ctx, token, onError, tagName, tag);
      const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
      const node = identity.isNode(res) ? res : new Scalar.Scalar(res);
      node.range = coll.range;
      node.tag = tagName;
      if (tag?.format)
        node.format = tag.format;
      return node;
    }
    __name(composeCollection, "composeCollection");
    exports.composeCollection = composeCollection;
  }
});

// node_modules/yaml/dist/compose/resolve-block-scalar.js
var require_resolve_block_scalar = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function resolveBlockScalar(ctx, scalar, onError) {
      const start = scalar.offset;
      const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
      if (!header)
        return { value: "", type: null, comment: "", range: [start, start, start] };
      const type = header.mode === ">" ? Scalar.Scalar.BLOCK_FOLDED : Scalar.Scalar.BLOCK_LITERAL;
      const lines = scalar.source ? splitLines(scalar.source) : [];
      let chompStart = lines.length;
      for (let i = lines.length - 1; i >= 0; --i) {
        const content = lines[i][1];
        if (content === "" || content === "\r")
          chompStart = i;
        else
          break;
      }
      if (chompStart === 0) {
        const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
        let end2 = start + header.length;
        if (scalar.source)
          end2 += scalar.source.length;
        return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
      }
      let trimIndent = scalar.indent + header.indent;
      let offset = scalar.offset + header.length;
      let contentStart = 0;
      for (let i = 0; i < chompStart; ++i) {
        const [indent, content] = lines[i];
        if (content === "" || content === "\r") {
          if (header.indent === 0 && indent.length > trimIndent)
            trimIndent = indent.length;
        } else {
          if (indent.length < trimIndent) {
            const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
            onError(offset + indent.length, "MISSING_CHAR", message);
          }
          if (header.indent === 0)
            trimIndent = indent.length;
          contentStart = i;
          if (trimIndent === 0 && !ctx.atRoot) {
            const message = "Block scalar values in collections must be indented";
            onError(offset, "BAD_INDENT", message);
          }
          break;
        }
        offset += indent.length + content.length + 1;
      }
      for (let i = lines.length - 1; i >= chompStart; --i) {
        if (lines[i][0].length > trimIndent)
          chompStart = i + 1;
      }
      let value = "";
      let sep = "";
      let prevMoreIndented = false;
      for (let i = 0; i < contentStart; ++i)
        value += lines[i][0].slice(trimIndent) + "\n";
      for (let i = contentStart; i < chompStart; ++i) {
        let [indent, content] = lines[i];
        offset += indent.length + content.length + 1;
        const crlf = content[content.length - 1] === "\r";
        if (crlf)
          content = content.slice(0, -1);
        if (content && indent.length < trimIndent) {
          const src = header.indent ? "explicit indentation indicator" : "first line";
          const message = `Block scalar lines must not be less indented than their ${src}`;
          onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
          indent = "";
        }
        if (type === Scalar.Scalar.BLOCK_LITERAL) {
          value += sep + indent.slice(trimIndent) + content;
          sep = "\n";
        } else if (indent.length > trimIndent || content[0] === "	") {
          if (sep === " ")
            sep = "\n";
          else if (!prevMoreIndented && sep === "\n")
            sep = "\n\n";
          value += sep + indent.slice(trimIndent) + content;
          sep = "\n";
          prevMoreIndented = true;
        } else if (content === "") {
          if (sep === "\n")
            value += "\n";
          else
            sep = "\n";
        } else {
          value += sep + content;
          sep = " ";
          prevMoreIndented = false;
        }
      }
      switch (header.chomp) {
        case "-":
          break;
        case "+":
          for (let i = chompStart; i < lines.length; ++i)
            value += "\n" + lines[i][0].slice(trimIndent);
          if (value[value.length - 1] !== "\n")
            value += "\n";
          break;
        default:
          value += "\n";
      }
      const end = start + header.length + scalar.source.length;
      return { value, type, comment: header.comment, range: [start, end, end] };
    }
    __name(resolveBlockScalar, "resolveBlockScalar");
    function parseBlockScalarHeader({ offset, props }, strict, onError) {
      if (props[0].type !== "block-scalar-header") {
        onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
        return null;
      }
      const { source } = props[0];
      const mode = source[0];
      let indent = 0;
      let chomp = "";
      let error = -1;
      for (let i = 1; i < source.length; ++i) {
        const ch = source[i];
        if (!chomp && (ch === "-" || ch === "+"))
          chomp = ch;
        else {
          const n = Number(ch);
          if (!indent && n)
            indent = n;
          else if (error === -1)
            error = offset + i;
        }
      }
      if (error !== -1)
        onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
      let hasSpace = false;
      let comment = "";
      let length = source.length;
      for (let i = 1; i < props.length; ++i) {
        const token = props[i];
        switch (token.type) {
          case "space":
            hasSpace = true;
          // fallthrough
          case "newline":
            length += token.source.length;
            break;
          case "comment":
            if (strict && !hasSpace) {
              const message = "Comments must be separated from other tokens by white space characters";
              onError(token, "MISSING_CHAR", message);
            }
            length += token.source.length;
            comment = token.source.substring(1);
            break;
          case "error":
            onError(token, "UNEXPECTED_TOKEN", token.message);
            length += token.source.length;
            break;
          /* istanbul ignore next should not happen */
          default: {
            const message = `Unexpected token in block scalar header: ${token.type}`;
            onError(token, "UNEXPECTED_TOKEN", message);
            const ts = token.source;
            if (ts && typeof ts === "string")
              length += ts.length;
          }
        }
      }
      return { mode, indent, chomp, comment, length };
    }
    __name(parseBlockScalarHeader, "parseBlockScalarHeader");
    function splitLines(source) {
      const split = source.split(/\n( *)/);
      const first = split[0];
      const m = first.match(/^( *)/);
      const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
      const lines = [line0];
      for (let i = 1; i < split.length; i += 2)
        lines.push([split[i], split[i + 1]]);
      return lines;
    }
    __name(splitLines, "splitLines");
    exports.resolveBlockScalar = resolveBlockScalar;
  }
});

// node_modules/yaml/dist/compose/resolve-flow-scalar.js
var require_resolve_flow_scalar = __commonJS({
  "node_modules/yaml/dist/compose/resolve-flow-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var resolveEnd = require_resolve_end();
    function resolveFlowScalar(scalar, strict, onError) {
      const { offset, type, source, end } = scalar;
      let _type;
      let value;
      const _onError = /* @__PURE__ */ __name((rel, code, msg) => onError(offset + rel, code, msg), "_onError");
      switch (type) {
        case "scalar":
          _type = Scalar.Scalar.PLAIN;
          value = plainValue(source, _onError);
          break;
        case "single-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_SINGLE;
          value = singleQuotedValue(source, _onError);
          break;
        case "double-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_DOUBLE;
          value = doubleQuotedValue(source, _onError);
          break;
        /* istanbul ignore next should not happen */
        default:
          onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
          return {
            value: "",
            type: null,
            comment: "",
            range: [offset, offset + source.length, offset + source.length]
          };
      }
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, strict, onError);
      return {
        value,
        type: _type,
        comment: re.comment,
        range: [offset, valueEnd, re.offset]
      };
    }
    __name(resolveFlowScalar, "resolveFlowScalar");
    function plainValue(source, onError) {
      let badChar = "";
      switch (source[0]) {
        /* istanbul ignore next should not happen */
        case "	":
          badChar = "a tab character";
          break;
        case ",":
          badChar = "flow indicator character ,";
          break;
        case "%":
          badChar = "directive indicator character %";
          break;
        case "|":
        case ">": {
          badChar = `block scalar indicator ${source[0]}`;
          break;
        }
        case "@":
        case "`": {
          badChar = `reserved character ${source[0]}`;
          break;
        }
      }
      if (badChar)
        onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
      return unfoldLines(source);
    }
    __name(plainValue, "plainValue");
    function singleQuotedValue(source, onError) {
      if (source[source.length - 1] !== "'" || source.length === 1)
        onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
      return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
    }
    __name(singleQuotedValue, "singleQuotedValue");
    function unfoldLines(source) {
      const line = /(.*?)\r?\n/sy;
      let match = line.exec(source);
      if (!match)
        return source;
      let trimEnd, trimBoth;
      try {
        trimEnd = new RegExp("(?<![ 	])[ 	]+$");
        trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
      } catch {
        trimEnd = /[ \t]+$/;
        trimBoth = /^[ \t]+|[ \t]+$/g;
      }
      let res = match[1].replace(trimEnd, "");
      let sep = " ";
      let pos = line.lastIndex;
      while (match = line.exec(source)) {
        const lm = match[1].replace(trimBoth, "");
        if (lm === "") {
          if (sep === "\n")
            res += sep;
          else
            sep = "\n";
        } else {
          res += sep + lm;
          sep = " ";
        }
        pos = line.lastIndex;
      }
      const last = /[ \t]*(.*)/sy;
      last.lastIndex = pos;
      match = last.exec(source);
      return res + sep + (match?.[1] ?? "");
    }
    __name(unfoldLines, "unfoldLines");
    function doubleQuotedValue(source, onError) {
      let res = "";
      for (let i = 1; i < source.length - 1; ++i) {
        const ch = source[i];
        if (ch === "\r" && source[i + 1] === "\n")
          continue;
        if (ch === "\n") {
          const { fold, offset } = foldNewline(source, i);
          res += fold;
          i = offset;
        } else if (ch === "\\") {
          let next = source[++i];
          const cc = escapeCodes[next];
          if (cc)
            res += cc;
          else if (next === "\n") {
            next = source[i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "\r" && source[i + 1] === "\n") {
            next = source[++i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "x" || next === "u" || next === "U") {
            const length = next === "x" ? 2 : next === "u" ? 4 : 8;
            res += parseCharCode(source, i + 1, length, onError);
            i += length;
          } else {
            const raw = source.substr(i - 1, 2);
            onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
            res += raw;
          }
        } else if (ch === " " || ch === "	") {
          const wsStart = i;
          let next = source[i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
          if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
            res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
        } else {
          res += ch;
        }
      }
      if (source[source.length - 1] !== '"' || source.length === 1)
        onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
      return res;
    }
    __name(doubleQuotedValue, "doubleQuotedValue");
    function foldNewline(source, offset) {
      let fold = "";
      let ch = source[offset + 1];
      while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
        if (ch === "\r" && source[offset + 2] !== "\n")
          break;
        if (ch === "\n")
          fold += "\n";
        offset += 1;
        ch = source[offset + 1];
      }
      if (!fold)
        fold = " ";
      return { fold, offset };
    }
    __name(foldNewline, "foldNewline");
    var escapeCodes = {
      "0": "\0",
      // null character
      a: "\x07",
      // bell character
      b: "\b",
      // backspace
      e: "\x1B",
      // escape character
      f: "\f",
      // form feed
      n: "\n",
      // line feed
      r: "\r",
      // carriage return
      t: "	",
      // horizontal tab
      v: "\v",
      // vertical tab
      N: "\x85",
      // Unicode next line
      _: "\xA0",
      // Unicode non-breaking space
      L: "\u2028",
      // Unicode line separator
      P: "\u2029",
      // Unicode paragraph separator
      " ": " ",
      '"': '"',
      "/": "/",
      "\\": "\\",
      "	": "	"
    };
    function parseCharCode(source, offset, length, onError) {
      const cc = source.substr(offset, length);
      const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
      const code = ok ? parseInt(cc, 16) : NaN;
      try {
        return String.fromCodePoint(code);
      } catch {
        const raw = source.substr(offset - 2, length + 2);
        onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
        return raw;
      }
    }
    __name(parseCharCode, "parseCharCode");
    exports.resolveFlowScalar = resolveFlowScalar;
  }
});

// node_modules/yaml/dist/compose/compose-scalar.js
var require_compose_scalar = __commonJS({
  "node_modules/yaml/dist/compose/compose-scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    function composeScalar(ctx, token, tagToken, onError) {
      const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar.resolveBlockScalar(ctx, token, onError) : resolveFlowScalar.resolveFlowScalar(token, ctx.options.strict, onError);
      const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
      let tag;
      if (ctx.options.stringKeys && ctx.atKey) {
        tag = ctx.schema[identity.SCALAR];
      } else if (tagName)
        tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
      else if (token.type === "scalar")
        tag = findScalarTagByTest(ctx, value, token, onError);
      else
        tag = ctx.schema[identity.SCALAR];
      let scalar;
      try {
        const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
        scalar = identity.isScalar(res) ? res : new Scalar.Scalar(res);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
        scalar = new Scalar.Scalar(value);
      }
      scalar.range = range;
      scalar.source = value;
      if (type)
        scalar.type = type;
      if (tagName)
        scalar.tag = tagName;
      if (tag.format)
        scalar.format = tag.format;
      if (comment)
        scalar.comment = comment;
      return scalar;
    }
    __name(composeScalar, "composeScalar");
    function findScalarTagByName(schema, value, tagName, tagToken, onError) {
      if (tagName === "!")
        return schema[identity.SCALAR];
      const matchWithTest = [];
      for (const tag of schema.tags) {
        if (!tag.collection && tag.tag === tagName) {
          if (tag.default && tag.test)
            matchWithTest.push(tag);
          else
            return tag;
        }
      }
      for (const tag of matchWithTest)
        if (tag.test?.test(value))
          return tag;
      const kt = schema.knownTags[tagName];
      if (kt && !kt.collection) {
        schema.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
        return kt;
      }
      onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
      return schema[identity.SCALAR];
    }
    __name(findScalarTagByName, "findScalarTagByName");
    function findScalarTagByTest({ atKey, directives, schema }, value, token, onError) {
      const tag = schema.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema[identity.SCALAR];
      if (schema.compat) {
        const compat = schema.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema[identity.SCALAR];
        if (tag.tag !== compat.tag) {
          const ts = directives.tagString(tag.tag);
          const cs = directives.tagString(compat.tag);
          const msg = `Value may be parsed as either ${ts} or ${cs}`;
          onError(token, "TAG_RESOLVE_FAILED", msg, true);
        }
      }
      return tag;
    }
    __name(findScalarTagByTest, "findScalarTagByTest");
    exports.composeScalar = composeScalar;
  }
});

// node_modules/yaml/dist/compose/util-empty-scalar-position.js
var require_util_empty_scalar_position = __commonJS({
  "node_modules/yaml/dist/compose/util-empty-scalar-position.js"(exports) {
    "use strict";
    function emptyScalarPosition(offset, before, pos) {
      if (before) {
        pos ?? (pos = before.length);
        for (let i = pos - 1; i >= 0; --i) {
          let st = before[i];
          switch (st.type) {
            case "space":
            case "comment":
            case "newline":
              offset -= st.source.length;
              continue;
          }
          st = before[++i];
          while (st?.type === "space") {
            offset += st.source.length;
            st = before[++i];
          }
          break;
        }
      }
      return offset;
    }
    __name(emptyScalarPosition, "emptyScalarPosition");
    exports.emptyScalarPosition = emptyScalarPosition;
  }
});

// node_modules/yaml/dist/compose/compose-node.js
var require_compose_node = __commonJS({
  "node_modules/yaml/dist/compose/compose-node.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var composeCollection = require_compose_collection();
    var composeScalar = require_compose_scalar();
    var resolveEnd = require_resolve_end();
    var utilEmptyScalarPosition = require_util_empty_scalar_position();
    var CN = { composeNode, composeEmptyNode };
    function composeNode(ctx, token, props, onError) {
      const atKey = ctx.atKey;
      const { spaceBefore, comment, anchor, tag } = props;
      let node;
      let isSrcToken = true;
      switch (token.type) {
        case "alias":
          node = composeAlias(ctx, token, onError);
          if (anchor || tag)
            onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
          break;
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
        case "block-scalar":
          node = composeScalar.composeScalar(ctx, token, tag, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
          break;
        case "block-map":
        case "block-seq":
        case "flow-collection":
          try {
            node = composeCollection.composeCollection(CN, ctx, token, props, onError);
            if (anchor)
              node.anchor = anchor.source.substring(1);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            onError(token, "RESOURCE_EXHAUSTION", message);
          }
          break;
        default: {
          const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
          onError(token, "UNEXPECTED_TOKEN", message);
          isSrcToken = false;
        }
      }
      node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
      if (anchor && node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      if (atKey && ctx.options.stringKeys && (!identity.isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
        const msg = "With stringKeys, all keys must be strings";
        onError(tag ?? token, "NON_STRING_KEY", msg);
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        if (token.type === "scalar" && token.source === "")
          node.comment = comment;
        else
          node.commentBefore = comment;
      }
      if (ctx.options.keepSourceTokens && isSrcToken)
        node.srcToken = token;
      return node;
    }
    __name(composeNode, "composeNode");
    function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
      const token = {
        type: "scalar",
        offset: utilEmptyScalarPosition.emptyScalarPosition(offset, before, pos),
        indent: -1,
        source: ""
      };
      const node = composeScalar.composeScalar(ctx, token, tag, onError);
      if (anchor) {
        node.anchor = anchor.source.substring(1);
        if (node.anchor === "")
          onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        node.comment = comment;
        node.range[2] = end;
      }
      return node;
    }
    __name(composeEmptyNode, "composeEmptyNode");
    function composeAlias({ options }, { offset, source, end }, onError) {
      const alias = new Alias.Alias(source.substring(1));
      if (alias.source === "")
        onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
      if (alias.source.endsWith(":"))
        onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, options.strict, onError);
      alias.range = [offset, valueEnd, re.offset];
      if (re.comment)
        alias.comment = re.comment;
      return alias;
    }
    __name(composeAlias, "composeAlias");
    exports.composeEmptyNode = composeEmptyNode;
    exports.composeNode = composeNode;
  }
});

// node_modules/yaml/dist/compose/compose-doc.js
var require_compose_doc = __commonJS({
  "node_modules/yaml/dist/compose/compose-doc.js"(exports) {
    "use strict";
    var Document = require_Document();
    var composeNode = require_compose_node();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    function composeDoc(options, directives, { offset, start, value, end }, onError) {
      const opts = Object.assign({ _directives: directives }, options);
      const doc = new Document.Document(void 0, opts);
      const ctx = {
        atKey: false,
        atRoot: true,
        directives: doc.directives,
        options: doc.options,
        schema: doc.schema
      };
      const props = resolveProps.resolveProps(start, {
        indicator: "doc-start",
        next: value ?? end?.[0],
        offset,
        onError,
        parentIndent: 0,
        startOnNewline: true
      });
      if (props.found) {
        doc.directives.docStart = true;
        if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
          onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
      }
      doc.contents = value ? composeNode.composeNode(ctx, value, props, onError) : composeNode.composeEmptyNode(ctx, props.end, start, null, props, onError);
      const contentEnd = doc.contents.range[2];
      const re = resolveEnd.resolveEnd(end, contentEnd, false, onError);
      if (re.comment)
        doc.comment = re.comment;
      doc.range = [offset, contentEnd, re.offset];
      return doc;
    }
    __name(composeDoc, "composeDoc");
    exports.composeDoc = composeDoc;
  }
});

// node_modules/yaml/dist/compose/composer.js
var require_composer = __commonJS({
  "node_modules/yaml/dist/compose/composer.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var directives = require_directives();
    var Document = require_Document();
    var errors = require_errors();
    var identity = require_identity();
    var composeDoc = require_compose_doc();
    var resolveEnd = require_resolve_end();
    function getErrorPos(src) {
      if (typeof src === "number")
        return [src, src + 1];
      if (Array.isArray(src))
        return src.length === 2 ? src : [src[0], src[1]];
      const { offset, source } = src;
      return [offset, offset + (typeof source === "string" ? source.length : 1)];
    }
    __name(getErrorPos, "getErrorPos");
    function parsePrelude(prelude) {
      let comment = "";
      let atComment = false;
      let afterEmptyLine = false;
      for (let i = 0; i < prelude.length; ++i) {
        const source = prelude[i];
        switch (source[0]) {
          case "#":
            comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
            atComment = true;
            afterEmptyLine = false;
            break;
          case "%":
            if (prelude[i + 1]?.[0] !== "#")
              i += 1;
            atComment = false;
            break;
          default:
            if (!atComment)
              afterEmptyLine = true;
            atComment = false;
        }
      }
      return { comment, afterEmptyLine };
    }
    __name(parsePrelude, "parsePrelude");
    var Composer2 = class {
      static {
        __name(this, "Composer");
      }
      constructor(options = {}) {
        this.doc = null;
        this.atDirectives = false;
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
        this.onError = (source, code, message, warning) => {
          const pos = getErrorPos(source);
          if (warning)
            this.warnings.push(new errors.YAMLWarning(pos, code, message));
          else
            this.errors.push(new errors.YAMLParseError(pos, code, message));
        };
        this.directives = new directives.Directives({ version: options.version || "1.2" });
        this.options = options;
      }
      decorate(doc, afterDoc) {
        const { comment, afterEmptyLine } = parsePrelude(this.prelude);
        if (comment) {
          const dc = doc.contents;
          if (afterDoc) {
            doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
          } else if (afterEmptyLine || doc.directives.docStart || !dc) {
            doc.commentBefore = comment;
          } else if (identity.isCollection(dc) && !dc.flow && dc.items.length > 0) {
            let it = dc.items[0];
            if (identity.isPair(it))
              it = it.key;
            const cb = it.commentBefore;
            it.commentBefore = cb ? `${comment}
${cb}` : comment;
          } else {
            const cb = dc.commentBefore;
            dc.commentBefore = cb ? `${comment}
${cb}` : comment;
          }
        }
        if (afterDoc) {
          for (let i = 0; i < this.errors.length; ++i)
            doc.errors.push(this.errors[i]);
          for (let i = 0; i < this.warnings.length; ++i)
            doc.warnings.push(this.warnings[i]);
        } else {
          doc.errors = this.errors;
          doc.warnings = this.warnings;
        }
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
      }
      /**
       * Current stream status information.
       *
       * Mostly useful at the end of input for an empty stream.
       */
      streamInfo() {
        return {
          comment: parsePrelude(this.prelude).comment,
          directives: this.directives,
          errors: this.errors,
          warnings: this.warnings
        };
      }
      /**
       * Compose tokens into documents.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *compose(tokens, forceDoc = false, endOffset = -1) {
        for (const token of tokens)
          yield* this.next(token);
        yield* this.end(forceDoc, endOffset);
      }
      /** Advance the composer by one CST token. */
      *next(token) {
        if (node_process.env.LOG_STREAM)
          console.dir(token, { depth: null });
        switch (token.type) {
          case "directive":
            this.directives.add(token.source, (offset, message, warning) => {
              const pos = getErrorPos(token);
              pos[0] += offset;
              this.onError(pos, "BAD_DIRECTIVE", message, warning);
            });
            this.prelude.push(token.source);
            this.atDirectives = true;
            break;
          case "document": {
            const doc = composeDoc.composeDoc(this.options, this.directives, token, this.onError);
            if (this.atDirectives && !doc.directives.docStart)
              this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
            this.decorate(doc, false);
            if (this.doc)
              yield this.doc;
            this.doc = doc;
            this.atDirectives = false;
            break;
          }
          case "byte-order-mark":
          case "space":
            break;
          case "comment":
          case "newline":
            this.prelude.push(token.source);
            break;
          case "error": {
            const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
            const error = new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
            if (this.atDirectives || !this.doc)
              this.errors.push(error);
            else
              this.doc.errors.push(error);
            break;
          }
          case "doc-end": {
            if (!this.doc) {
              const msg = "Unexpected doc-end without preceding document";
              this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
              break;
            }
            this.doc.directives.docEnd = true;
            const end = resolveEnd.resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
            this.decorate(this.doc, true);
            if (end.comment) {
              const dc = this.doc.comment;
              this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
            }
            this.doc.range[2] = end.offset;
            break;
          }
          default:
            this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
        }
      }
      /**
       * Call at end of input to yield any remaining document.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *end(forceDoc = false, endOffset = -1) {
        if (this.doc) {
          this.decorate(this.doc, true);
          yield this.doc;
          this.doc = null;
        } else if (forceDoc) {
          const opts = Object.assign({ _directives: this.directives }, this.options);
          const doc = new Document.Document(void 0, opts);
          if (this.atDirectives)
            this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
          doc.range = [0, endOffset, endOffset];
          this.decorate(doc, false);
          yield doc;
        }
      }
    };
    exports.Composer = Composer2;
  }
});

// node_modules/yaml/dist/parse/cst-scalar.js
var require_cst_scalar = __commonJS({
  "node_modules/yaml/dist/parse/cst-scalar.js"(exports) {
    "use strict";
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    var errors = require_errors();
    var stringifyString = require_stringifyString();
    function resolveAsScalar(token, strict = true, onError) {
      if (token) {
        const _onError = /* @__PURE__ */ __name((pos, code, message) => {
          const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
          if (onError)
            onError(offset, code, message);
          else
            throw new errors.YAMLParseError([offset, offset + 1], code, message);
        }, "_onError");
        switch (token.type) {
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return resolveFlowScalar.resolveFlowScalar(token, strict, _onError);
          case "block-scalar":
            return resolveBlockScalar.resolveBlockScalar({ options: { strict } }, token, _onError);
        }
      }
      return null;
    }
    __name(resolveAsScalar, "resolveAsScalar");
    function createScalarToken(value, context) {
      const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey,
        indent: indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      const end = context.end ?? [
        { type: "newline", offset: -1, indent, source: "\n" }
      ];
      switch (source[0]) {
        case "|":
        case ">": {
          const he = source.indexOf("\n");
          const head = source.substring(0, he);
          const body = source.substring(he + 1) + "\n";
          const props = [
            { type: "block-scalar-header", offset, indent, source: head }
          ];
          if (!addEndtoBlockProps(props, end))
            props.push({ type: "newline", offset: -1, indent, source: "\n" });
          return { type: "block-scalar", offset, indent, props, source: body };
        }
        case '"':
          return { type: "double-quoted-scalar", offset, indent, source, end };
        case "'":
          return { type: "single-quoted-scalar", offset, indent, source, end };
        default:
          return { type: "scalar", offset, indent, source, end };
      }
    }
    __name(createScalarToken, "createScalarToken");
    function setScalarValue(token, value, context = {}) {
      let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
      let indent = "indent" in token ? token.indent : null;
      if (afterKey && typeof indent === "number")
        indent += 2;
      if (!type)
        switch (token.type) {
          case "single-quoted-scalar":
            type = "QUOTE_SINGLE";
            break;
          case "double-quoted-scalar":
            type = "QUOTE_DOUBLE";
            break;
          case "block-scalar": {
            const header = token.props[0];
            if (header.type !== "block-scalar-header")
              throw new Error("Invalid block scalar header");
            type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
            break;
          }
          default:
            type = "PLAIN";
        }
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey: implicitKey || indent === null,
        indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      switch (source[0]) {
        case "|":
        case ">":
          setBlockScalarValue(token, source);
          break;
        case '"':
          setFlowScalarValue(token, source, "double-quoted-scalar");
          break;
        case "'":
          setFlowScalarValue(token, source, "single-quoted-scalar");
          break;
        default:
          setFlowScalarValue(token, source, "scalar");
      }
    }
    __name(setScalarValue, "setScalarValue");
    function setBlockScalarValue(token, source) {
      const he = source.indexOf("\n");
      const head = source.substring(0, he);
      const body = source.substring(he + 1) + "\n";
      if (token.type === "block-scalar") {
        const header = token.props[0];
        if (header.type !== "block-scalar-header")
          throw new Error("Invalid block scalar header");
        header.source = head;
        token.source = body;
      } else {
        const { offset } = token;
        const indent = "indent" in token ? token.indent : -1;
        const props = [
          { type: "block-scalar-header", offset, indent, source: head }
        ];
        if (!addEndtoBlockProps(props, "end" in token ? token.end : void 0))
          props.push({ type: "newline", offset: -1, indent, source: "\n" });
        for (const key of Object.keys(token))
          if (key !== "type" && key !== "offset")
            delete token[key];
        Object.assign(token, { type: "block-scalar", indent, props, source: body });
      }
    }
    __name(setBlockScalarValue, "setBlockScalarValue");
    function addEndtoBlockProps(props, end) {
      if (end)
        for (const st of end)
          switch (st.type) {
            case "space":
            case "comment":
              props.push(st);
              break;
            case "newline":
              props.push(st);
              return true;
          }
      return false;
    }
    __name(addEndtoBlockProps, "addEndtoBlockProps");
    function setFlowScalarValue(token, source, type) {
      switch (token.type) {
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          token.type = type;
          token.source = source;
          break;
        case "block-scalar": {
          const end = token.props.slice(1);
          let oa = source.length;
          if (token.props[0].type === "block-scalar-header")
            oa -= token.props[0].source.length;
          for (const tok of end)
            tok.offset += oa;
          delete token.props;
          Object.assign(token, { type, source, end });
          break;
        }
        case "block-map":
        case "block-seq": {
          const offset = token.offset + source.length;
          const nl = { type: "newline", offset, indent: token.indent, source: "\n" };
          delete token.items;
          Object.assign(token, { type, source, end: [nl] });
          break;
        }
        default: {
          const indent = "indent" in token ? token.indent : -1;
          const end = "end" in token && Array.isArray(token.end) ? token.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
          for (const key of Object.keys(token))
            if (key !== "type" && key !== "offset")
              delete token[key];
          Object.assign(token, { type, indent, source, end });
        }
      }
    }
    __name(setFlowScalarValue, "setFlowScalarValue");
    exports.createScalarToken = createScalarToken;
    exports.resolveAsScalar = resolveAsScalar;
    exports.setScalarValue = setScalarValue;
  }
});

// node_modules/yaml/dist/parse/cst-stringify.js
var require_cst_stringify = __commonJS({
  "node_modules/yaml/dist/parse/cst-stringify.js"(exports) {
    "use strict";
    var stringify = /* @__PURE__ */ __name((cst) => "type" in cst ? stringifyToken(cst) : stringifyItem(cst), "stringify");
    function stringifyToken(token) {
      switch (token.type) {
        case "block-scalar": {
          let res = "";
          for (const tok of token.props)
            res += stringifyToken(tok);
          return res + token.source;
        }
        case "block-map":
        case "block-seq": {
          let res = "";
          for (const item of token.items)
            res += stringifyItem(item);
          return res;
        }
        case "flow-collection": {
          let res = token.start.source;
          for (const item of token.items)
            res += stringifyItem(item);
          for (const st of token.end)
            res += st.source;
          return res;
        }
        case "document": {
          let res = stringifyItem(token);
          if (token.end)
            for (const st of token.end)
              res += st.source;
          return res;
        }
        default: {
          let res = token.source;
          if ("end" in token && token.end)
            for (const st of token.end)
              res += st.source;
          return res;
        }
      }
    }
    __name(stringifyToken, "stringifyToken");
    function stringifyItem({ start, key, sep, value }) {
      let res = "";
      for (const st of start)
        res += st.source;
      if (key)
        res += stringifyToken(key);
      if (sep)
        for (const st of sep)
          res += st.source;
      if (value)
        res += stringifyToken(value);
      return res;
    }
    __name(stringifyItem, "stringifyItem");
    exports.stringify = stringify;
  }
});

// node_modules/yaml/dist/parse/cst-visit.js
var require_cst_visit = __commonJS({
  "node_modules/yaml/dist/parse/cst-visit.js"(exports) {
    "use strict";
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove item");
    function visit(cst, visitor) {
      if ("type" in cst && cst.type === "document")
        cst = { start: cst.start, value: cst.value };
      _visit(Object.freeze([]), cst, visitor);
    }
    __name(visit, "visit");
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    visit.itemAtPath = (cst, path3) => {
      let item = cst;
      for (const [field, index] of path3) {
        const tok = item?.[field];
        if (tok && "items" in tok) {
          item = tok.items[index];
        } else
          return void 0;
      }
      return item;
    };
    visit.parentCollection = (cst, path3) => {
      const parent = visit.itemAtPath(cst, path3.slice(0, -1));
      const field = path3[path3.length - 1][0];
      const coll = parent?.[field];
      if (coll && "items" in coll)
        return coll;
      throw new Error("Parent collection not found");
    };
    function _visit(path3, item, visitor) {
      let ctrl = visitor(item, path3);
      if (typeof ctrl === "symbol")
        return ctrl;
      for (const field of ["key", "value"]) {
        const token = item[field];
        if (token && "items" in token) {
          for (let i = 0; i < token.items.length; ++i) {
            const ci = _visit(Object.freeze(path3.concat([[field, i]])), token.items[i], visitor);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              token.items.splice(i, 1);
              i -= 1;
            }
          }
          if (typeof ctrl === "function" && field === "key")
            ctrl = ctrl(item, path3);
        }
      }
      return typeof ctrl === "function" ? ctrl(item, path3) : ctrl;
    }
    __name(_visit, "_visit");
    exports.visit = visit;
  }
});

// node_modules/yaml/dist/parse/cst.js
var require_cst = __commonJS({
  "node_modules/yaml/dist/parse/cst.js"(exports) {
    "use strict";
    var cstScalar = require_cst_scalar();
    var cstStringify = require_cst_stringify();
    var cstVisit = require_cst_visit();
    var BOM = "\uFEFF";
    var DOCUMENT = "";
    var FLOW_END = "";
    var SCALAR = "";
    var isCollection = /* @__PURE__ */ __name((token) => !!token && "items" in token, "isCollection");
    var isScalar2 = /* @__PURE__ */ __name((token) => !!token && (token.type === "scalar" || token.type === "single-quoted-scalar" || token.type === "double-quoted-scalar" || token.type === "block-scalar"), "isScalar");
    function prettyToken(token) {
      switch (token) {
        case BOM:
          return "<BOM>";
        case DOCUMENT:
          return "<DOC>";
        case FLOW_END:
          return "<FLOW_END>";
        case SCALAR:
          return "<SCALAR>";
        default:
          return JSON.stringify(token);
      }
    }
    __name(prettyToken, "prettyToken");
    function tokenType(source) {
      switch (source) {
        case BOM:
          return "byte-order-mark";
        case DOCUMENT:
          return "doc-mode";
        case FLOW_END:
          return "flow-error-end";
        case SCALAR:
          return "scalar";
        case "---":
          return "doc-start";
        case "...":
          return "doc-end";
        case "":
        case "\n":
        case "\r\n":
          return "newline";
        case "-":
          return "seq-item-ind";
        case "?":
          return "explicit-key-ind";
        case ":":
          return "map-value-ind";
        case "{":
          return "flow-map-start";
        case "}":
          return "flow-map-end";
        case "[":
          return "flow-seq-start";
        case "]":
          return "flow-seq-end";
        case ",":
          return "comma";
      }
      switch (source[0]) {
        case " ":
        case "	":
          return "space";
        case "#":
          return "comment";
        case "%":
          return "directive-line";
        case "*":
          return "alias";
        case "&":
          return "anchor";
        case "!":
          return "tag";
        case "'":
          return "single-quoted-scalar";
        case '"':
          return "double-quoted-scalar";
        case "|":
        case ">":
          return "block-scalar-header";
      }
      return null;
    }
    __name(tokenType, "tokenType");
    exports.createScalarToken = cstScalar.createScalarToken;
    exports.resolveAsScalar = cstScalar.resolveAsScalar;
    exports.setScalarValue = cstScalar.setScalarValue;
    exports.stringify = cstStringify.stringify;
    exports.visit = cstVisit.visit;
    exports.BOM = BOM;
    exports.DOCUMENT = DOCUMENT;
    exports.FLOW_END = FLOW_END;
    exports.SCALAR = SCALAR;
    exports.isCollection = isCollection;
    exports.isScalar = isScalar2;
    exports.prettyToken = prettyToken;
    exports.tokenType = tokenType;
  }
});

// node_modules/yaml/dist/parse/lexer.js
var require_lexer = __commonJS({
  "node_modules/yaml/dist/parse/lexer.js"(exports) {
    "use strict";
    var cst = require_cst();
    function isEmpty(ch) {
      switch (ch) {
        case void 0:
        case " ":
        case "\n":
        case "\r":
        case "	":
          return true;
        default:
          return false;
      }
    }
    __name(isEmpty, "isEmpty");
    var hexDigits = new Set("0123456789ABCDEFabcdef");
    var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
    var flowIndicatorChars = new Set(",[]{}");
    var invalidAnchorChars = new Set(" ,[]{}\n\r	");
    var isNotAnchorChar = /* @__PURE__ */ __name((ch) => !ch || invalidAnchorChars.has(ch), "isNotAnchorChar");
    var Lexer2 = class {
      static {
        __name(this, "Lexer");
      }
      constructor() {
        this.atEnd = false;
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        this.buffer = "";
        this.flowKey = false;
        this.flowLevel = 0;
        this.indentNext = 0;
        this.indentValue = 0;
        this.lineEndPos = null;
        this.next = null;
        this.pos = 0;
      }
      /**
       * Generate YAML tokens from the `source` string. If `incomplete`,
       * a part of the last line may be left as a buffer for the next call.
       *
       * @returns A generator of lexical tokens
       */
      *lex(source, incomplete = false) {
        if (source) {
          if (typeof source !== "string")
            throw TypeError("source is not a string");
          this.buffer = this.buffer ? this.buffer + source : source;
          this.lineEndPos = null;
        }
        this.atEnd = !incomplete;
        let next = this.next ?? "stream";
        while (next && (incomplete || this.hasChars(1)))
          next = yield* this.parseNext(next);
      }
      atLineEnd() {
        let i = this.pos;
        let ch = this.buffer[i];
        while (ch === " " || ch === "	")
          ch = this.buffer[++i];
        if (!ch || ch === "#" || ch === "\n")
          return true;
        if (ch === "\r")
          return this.buffer[i + 1] === "\n";
        return false;
      }
      charAt(n) {
        return this.buffer[this.pos + n];
      }
      continueScalar(offset) {
        let ch = this.buffer[offset];
        if (this.indentNext > 0) {
          let indent = 0;
          while (ch === " ")
            ch = this.buffer[++indent + offset];
          if (ch === "\r") {
            const next = this.buffer[indent + offset + 1];
            if (next === "\n" || !next && !this.atEnd)
              return offset + indent + 1;
          }
          return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
        }
        if (ch === "-" || ch === ".") {
          const dt = this.buffer.substr(offset, 3);
          if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
            return -1;
        }
        return offset;
      }
      getLine() {
        let end = this.lineEndPos;
        if (typeof end !== "number" || end !== -1 && end < this.pos) {
          end = this.buffer.indexOf("\n", this.pos);
          this.lineEndPos = end;
        }
        if (end === -1)
          return this.atEnd ? this.buffer.substring(this.pos) : null;
        if (this.buffer[end - 1] === "\r")
          end -= 1;
        return this.buffer.substring(this.pos, end);
      }
      hasChars(n) {
        return this.pos + n <= this.buffer.length;
      }
      setNext(state) {
        this.buffer = this.buffer.substring(this.pos);
        this.pos = 0;
        this.lineEndPos = null;
        this.next = state;
        return null;
      }
      peek(n) {
        return this.buffer.substr(this.pos, n);
      }
      *parseNext(next) {
        switch (next) {
          case "stream":
            return yield* this.parseStream();
          case "line-start":
            return yield* this.parseLineStart();
          case "block-start":
            return yield* this.parseBlockStart();
          case "doc":
            return yield* this.parseDocument();
          case "flow":
            return yield* this.parseFlowCollection();
          case "quoted-scalar":
            return yield* this.parseQuotedScalar();
          case "block-scalar":
            return yield* this.parseBlockScalar();
          case "plain-scalar":
            return yield* this.parsePlainScalar();
        }
      }
      *parseStream() {
        let line = this.getLine();
        if (line === null)
          return this.setNext("stream");
        if (line[0] === cst.BOM) {
          yield* this.pushCount(1);
          line = line.substring(1);
        }
        if (line[0] === "%") {
          let dirEnd = line.length;
          let cs = line.indexOf("#");
          while (cs !== -1) {
            const ch = line[cs - 1];
            if (ch === " " || ch === "	") {
              dirEnd = cs - 1;
              break;
            } else {
              cs = line.indexOf("#", cs + 1);
            }
          }
          while (true) {
            const ch = line[dirEnd - 1];
            if (ch === " " || ch === "	")
              dirEnd -= 1;
            else
              break;
          }
          const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
          yield* this.pushCount(line.length - n);
          this.pushNewline();
          return "stream";
        }
        if (this.atLineEnd()) {
          const sp = yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - sp);
          yield* this.pushNewline();
          return "stream";
        }
        yield cst.DOCUMENT;
        return yield* this.parseLineStart();
      }
      *parseLineStart() {
        const ch = this.charAt(0);
        if (!ch && !this.atEnd)
          return this.setNext("line-start");
        if (ch === "-" || ch === ".") {
          if (!this.atEnd && !this.hasChars(4))
            return this.setNext("line-start");
          const s = this.peek(3);
          if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
            yield* this.pushCount(3);
            this.indentValue = 0;
            this.indentNext = 0;
            return s === "---" ? "doc" : "stream";
          }
        }
        this.indentValue = yield* this.pushSpaces(false);
        if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
          this.indentNext = this.indentValue;
        return yield* this.parseBlockStart();
      }
      *parseBlockStart() {
        const [ch0, ch1] = this.peek(2);
        if (!ch1 && !this.atEnd)
          return this.setNext("block-start");
        if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
          const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
          this.indentNext = this.indentValue + 1;
          this.indentValue += n;
          return "block-start";
        }
        return "doc";
      }
      *parseDocument() {
        yield* this.pushSpaces(true);
        const line = this.getLine();
        if (line === null)
          return this.setNext("doc");
        let n = yield* this.pushIndicators();
        switch (line[n]) {
          case "#":
            yield* this.pushCount(line.length - n);
          // fallthrough
          case void 0:
            yield* this.pushNewline();
            return yield* this.parseLineStart();
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel = 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            return "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "doc";
          case '"':
          case "'":
            return yield* this.parseQuotedScalar();
          case "|":
          case ">":
            n += yield* this.parseBlockScalarHeader();
            n += yield* this.pushSpaces(true);
            yield* this.pushCount(line.length - n);
            yield* this.pushNewline();
            return yield* this.parseBlockScalar();
          default:
            return yield* this.parsePlainScalar();
        }
      }
      *parseFlowCollection() {
        let nl, sp;
        let indent = -1;
        do {
          nl = yield* this.pushNewline();
          if (nl > 0) {
            sp = yield* this.pushSpaces(false);
            this.indentValue = indent = sp;
          } else {
            sp = 0;
          }
          sp += yield* this.pushSpaces(true);
        } while (nl + sp > 0);
        const line = this.getLine();
        if (line === null)
          return this.setNext("flow");
        if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
          const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
          if (!atFlowEndMarker) {
            this.flowLevel = 0;
            yield cst.FLOW_END;
            return yield* this.parseLineStart();
          }
        }
        let n = 0;
        while (line[n] === ",") {
          n += yield* this.pushCount(1);
          n += yield* this.pushSpaces(true);
          this.flowKey = false;
        }
        n += yield* this.pushIndicators();
        switch (line[n]) {
          case void 0:
            return "flow";
          case "#":
            yield* this.pushCount(line.length - n);
            return "flow";
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel += 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            this.flowKey = true;
            this.flowLevel -= 1;
            return this.flowLevel ? "flow" : "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "flow";
          case '"':
          case "'":
            this.flowKey = true;
            return yield* this.parseQuotedScalar();
          case ":": {
            const next = this.charAt(1);
            if (this.flowKey || isEmpty(next) || next === ",") {
              this.flowKey = false;
              yield* this.pushCount(1);
              yield* this.pushSpaces(true);
              return "flow";
            }
          }
          // fallthrough
          default:
            this.flowKey = false;
            return yield* this.parsePlainScalar();
        }
      }
      *parseQuotedScalar() {
        const quote = this.charAt(0);
        let end = this.buffer.indexOf(quote, this.pos + 1);
        if (quote === "'") {
          while (end !== -1 && this.buffer[end + 1] === "'")
            end = this.buffer.indexOf("'", end + 2);
        } else {
          while (end !== -1) {
            let n = 0;
            while (this.buffer[end - 1 - n] === "\\")
              n += 1;
            if (n % 2 === 0)
              break;
            end = this.buffer.indexOf('"', end + 1);
          }
        }
        const qb = this.buffer.substring(0, end);
        let nl = qb.indexOf("\n", this.pos);
        if (nl !== -1) {
          while (nl !== -1) {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = qb.indexOf("\n", cs);
          }
          if (nl !== -1) {
            end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
          }
        }
        if (end === -1) {
          if (!this.atEnd)
            return this.setNext("quoted-scalar");
          end = this.buffer.length;
        }
        yield* this.pushToIndex(end + 1, false);
        return this.flowLevel ? "flow" : "doc";
      }
      *parseBlockScalarHeader() {
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        let i = this.pos;
        while (true) {
          const ch = this.buffer[++i];
          if (ch === "+")
            this.blockScalarKeep = true;
          else if (ch > "0" && ch <= "9")
            this.blockScalarIndent = Number(ch) - 1;
          else if (ch !== "-")
            break;
        }
        return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
      }
      *parseBlockScalar() {
        let nl = this.pos - 1;
        let indent = 0;
        let ch;
        loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
          switch (ch) {
            case " ":
              indent += 1;
              break;
            case "\n":
              nl = i2;
              indent = 0;
              break;
            case "\r": {
              const next = this.buffer[i2 + 1];
              if (!next && !this.atEnd)
                return this.setNext("block-scalar");
              if (next === "\n")
                break;
            }
            // fallthrough
            default:
              break loop;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("block-scalar");
        if (indent >= this.indentNext) {
          if (this.blockScalarIndent === -1)
            this.indentNext = indent;
          else {
            this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
          }
          do {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = this.buffer.indexOf("\n", cs);
          } while (nl !== -1);
          if (nl === -1) {
            if (!this.atEnd)
              return this.setNext("block-scalar");
            nl = this.buffer.length;
          }
        }
        let i = nl + 1;
        ch = this.buffer[i];
        while (ch === " ")
          ch = this.buffer[++i];
        if (ch === "	") {
          while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
            ch = this.buffer[++i];
          nl = i - 1;
        } else if (!this.blockScalarKeep) {
          do {
            let i2 = nl - 1;
            let ch2 = this.buffer[i2];
            if (ch2 === "\r")
              ch2 = this.buffer[--i2];
            const lastChar = i2;
            while (ch2 === " ")
              ch2 = this.buffer[--i2];
            if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
              nl = i2;
            else
              break;
          } while (true);
        }
        yield cst.SCALAR;
        yield* this.pushToIndex(nl + 1, true);
        return yield* this.parseLineStart();
      }
      *parsePlainScalar() {
        const inFlow = this.flowLevel > 0;
        let end = this.pos - 1;
        let i = this.pos - 1;
        let ch;
        while (ch = this.buffer[++i]) {
          if (ch === ":") {
            const next = this.buffer[i + 1];
            if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
              break;
            end = i;
          } else if (isEmpty(ch)) {
            let next = this.buffer[i + 1];
            if (ch === "\r") {
              if (next === "\n") {
                i += 1;
                ch = "\n";
                next = this.buffer[i + 1];
              } else
                end = i;
            }
            if (next === "#" || inFlow && flowIndicatorChars.has(next))
              break;
            if (ch === "\n") {
              const cs = this.continueScalar(i + 1);
              if (cs === -1)
                break;
              i = Math.max(i, cs - 2);
            }
          } else {
            if (inFlow && flowIndicatorChars.has(ch))
              break;
            end = i;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("plain-scalar");
        yield cst.SCALAR;
        yield* this.pushToIndex(end + 1, true);
        return inFlow ? "flow" : "doc";
      }
      *pushCount(n) {
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos += n;
          return n;
        }
        return 0;
      }
      *pushToIndex(i, allowEmpty) {
        const s = this.buffer.slice(this.pos, i);
        if (s) {
          yield s;
          this.pos += s.length;
          return s.length;
        } else if (allowEmpty)
          yield "";
        return 0;
      }
      *pushIndicators() {
        let n = 0;
        loop: while (true) {
          switch (this.charAt(0)) {
            case "!":
              n += yield* this.pushTag();
              n += yield* this.pushSpaces(true);
              continue loop;
            case "&":
              n += yield* this.pushUntil(isNotAnchorChar);
              n += yield* this.pushSpaces(true);
              continue loop;
            case "-":
            // this is an error
            case "?":
            // this is an error outside flow collections
            case ":": {
              const inFlow = this.flowLevel > 0;
              const ch1 = this.charAt(1);
              if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
                if (!inFlow)
                  this.indentNext = this.indentValue + 1;
                else if (this.flowKey)
                  this.flowKey = false;
                n += yield* this.pushCount(1);
                n += yield* this.pushSpaces(true);
                continue loop;
              }
            }
          }
          break loop;
        }
        return n;
      }
      *pushTag() {
        if (this.charAt(1) === "<") {
          let i = this.pos + 2;
          let ch = this.buffer[i];
          while (!isEmpty(ch) && ch !== ">")
            ch = this.buffer[++i];
          return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
        } else {
          let i = this.pos + 1;
          let ch = this.buffer[i];
          while (ch) {
            if (tagChars.has(ch))
              ch = this.buffer[++i];
            else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
              ch = this.buffer[i += 3];
            } else
              break;
          }
          return yield* this.pushToIndex(i, false);
        }
      }
      *pushNewline() {
        const ch = this.buffer[this.pos];
        if (ch === "\n")
          return yield* this.pushCount(1);
        else if (ch === "\r" && this.charAt(1) === "\n")
          return yield* this.pushCount(2);
        else
          return 0;
      }
      *pushSpaces(allowTabs) {
        let i = this.pos - 1;
        let ch;
        do {
          ch = this.buffer[++i];
        } while (ch === " " || allowTabs && ch === "	");
        const n = i - this.pos;
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos = i;
        }
        return n;
      }
      *pushUntil(test) {
        let i = this.pos;
        let ch = this.buffer[i];
        while (!test(ch))
          ch = this.buffer[++i];
        return yield* this.pushToIndex(i, false);
      }
    };
    exports.Lexer = Lexer2;
  }
});

// node_modules/yaml/dist/parse/line-counter.js
var require_line_counter = __commonJS({
  "node_modules/yaml/dist/parse/line-counter.js"(exports) {
    "use strict";
    var LineCounter = class {
      static {
        __name(this, "LineCounter");
      }
      constructor() {
        this.lineStarts = [];
        this.addNewLine = (offset) => this.lineStarts.push(offset);
        this.linePos = (offset) => {
          let low = 0;
          let high = this.lineStarts.length;
          while (low < high) {
            const mid = low + high >> 1;
            if (this.lineStarts[mid] < offset)
              low = mid + 1;
            else
              high = mid;
          }
          if (this.lineStarts[low] === offset)
            return { line: low + 1, col: 1 };
          if (low === 0)
            return { line: 0, col: offset };
          const start = this.lineStarts[low - 1];
          return { line: low, col: offset - start + 1 };
        };
      }
    };
    exports.LineCounter = LineCounter;
  }
});

// node_modules/yaml/dist/parse/parser.js
var require_parser = __commonJS({
  "node_modules/yaml/dist/parse/parser.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var cst = require_cst();
    var lexer = require_lexer();
    function includesToken(list, type) {
      for (let i = 0; i < list.length; ++i)
        if (list[i].type === type)
          return true;
      return false;
    }
    __name(includesToken, "includesToken");
    function findNonEmptyIndex(list) {
      for (let i = 0; i < list.length; ++i) {
        switch (list[i].type) {
          case "space":
          case "comment":
          case "newline":
            break;
          default:
            return i;
        }
      }
      return -1;
    }
    __name(findNonEmptyIndex, "findNonEmptyIndex");
    function isFlowToken(token) {
      switch (token?.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
        case "flow-collection":
          return true;
        default:
          return false;
      }
    }
    __name(isFlowToken, "isFlowToken");
    function getPrevProps(parent) {
      switch (parent.type) {
        case "document":
          return parent.start;
        case "block-map": {
          const it = parent.items[parent.items.length - 1];
          return it.sep ?? it.start;
        }
        case "block-seq":
          return parent.items[parent.items.length - 1].start;
        /* istanbul ignore next should not happen */
        default:
          return [];
      }
    }
    __name(getPrevProps, "getPrevProps");
    function getFirstKeyStartProps(prev) {
      if (prev.length === 0)
        return [];
      let i = prev.length;
      loop: while (--i >= 0) {
        switch (prev[i].type) {
          case "doc-start":
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
          case "newline":
            break loop;
        }
      }
      while (prev[++i]?.type === "space") {
      }
      return prev.splice(i, prev.length);
    }
    __name(getFirstKeyStartProps, "getFirstKeyStartProps");
    function arrayPushArray(target, source) {
      if (source.length < 1e5)
        Array.prototype.push.apply(target, source);
      else
        for (let i = 0; i < source.length; ++i)
          target.push(source[i]);
    }
    __name(arrayPushArray, "arrayPushArray");
    function fixFlowSeqItems(fc) {
      if (fc.start.type === "flow-seq-start") {
        for (const it of fc.items) {
          if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
            if (it.key)
              it.value = it.key;
            delete it.key;
            if (isFlowToken(it.value)) {
              if (it.value.end)
                arrayPushArray(it.value.end, it.sep);
              else
                it.value.end = it.sep;
            } else
              arrayPushArray(it.start, it.sep);
            delete it.sep;
          }
        }
      }
    }
    __name(fixFlowSeqItems, "fixFlowSeqItems");
    var Parser2 = class {
      static {
        __name(this, "Parser");
      }
      /**
       * @param onNewLine - If defined, called separately with the start position of
       *   each new line (in `parse()`, including the start of input).
       */
      constructor(onNewLine) {
        this.atNewLine = true;
        this.atScalar = false;
        this.indent = 0;
        this.offset = 0;
        this.onKeyLine = false;
        this.stack = [];
        this.source = "";
        this.type = "";
        this.lexer = new lexer.Lexer();
        this.onNewLine = onNewLine;
      }
      /**
       * Parse `source` as a YAML stream.
       * If `incomplete`, a part of the last line may be left as a buffer for the next call.
       *
       * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
       *
       * @returns A generator of tokens representing each directive, document, and other structure.
       */
      *parse(source, incomplete = false) {
        if (this.onNewLine && this.offset === 0)
          this.onNewLine(0);
        for (const lexeme of this.lexer.lex(source, incomplete))
          yield* this.next(lexeme);
        if (!incomplete)
          yield* this.end();
      }
      /**
       * Advance the parser by the `source` of one lexical token.
       */
      *next(source) {
        this.source = source;
        if (node_process.env.LOG_TOKENS)
          console.log("|", cst.prettyToken(source));
        if (this.atScalar) {
          this.atScalar = false;
          yield* this.step();
          this.offset += source.length;
          return;
        }
        const type = cst.tokenType(source);
        if (!type) {
          const message = `Not a YAML token: ${source}`;
          yield* this.pop({ type: "error", offset: this.offset, message, source });
          this.offset += source.length;
        } else if (type === "scalar") {
          this.atNewLine = false;
          this.atScalar = true;
          this.type = "scalar";
        } else {
          this.type = type;
          yield* this.step();
          switch (type) {
            case "newline":
              this.atNewLine = true;
              this.indent = 0;
              if (this.onNewLine)
                this.onNewLine(this.offset + source.length);
              break;
            case "space":
              if (this.atNewLine && source[0] === " ")
                this.indent += source.length;
              break;
            case "explicit-key-ind":
            case "map-value-ind":
            case "seq-item-ind":
              if (this.atNewLine)
                this.indent += source.length;
              break;
            case "doc-mode":
            case "flow-error-end":
              return;
            default:
              this.atNewLine = false;
          }
          this.offset += source.length;
        }
      }
      /** Call at end of input to push out any remaining constructions */
      *end() {
        while (this.stack.length > 0)
          yield* this.pop();
      }
      get sourceToken() {
        const st = {
          type: this.type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
        return st;
      }
      *step() {
        const top = this.peek(1);
        if (this.type === "doc-end" && top?.type !== "doc-end") {
          while (this.stack.length > 0)
            yield* this.pop();
          this.stack.push({
            type: "doc-end",
            offset: this.offset,
            source: this.source
          });
          return;
        }
        if (!top)
          return yield* this.stream();
        switch (top.type) {
          case "document":
            return yield* this.document(top);
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return yield* this.scalar(top);
          case "block-scalar":
            return yield* this.blockScalar(top);
          case "block-map":
            return yield* this.blockMap(top);
          case "block-seq":
            return yield* this.blockSequence(top);
          case "flow-collection":
            return yield* this.flowCollection(top);
          case "doc-end":
            return yield* this.documentEnd(top);
        }
        yield* this.pop();
      }
      peek(n) {
        return this.stack[this.stack.length - n];
      }
      *pop(error) {
        const token = error ?? this.stack.pop();
        if (!token) {
          const message = "Tried to pop an empty stack";
          yield { type: "error", offset: this.offset, source: "", message };
        } else if (this.stack.length === 0) {
          yield token;
        } else {
          const top = this.peek(1);
          if (token.type === "block-scalar") {
            token.indent = "indent" in top ? top.indent : 0;
          } else if (token.type === "flow-collection" && top.type === "document") {
            token.indent = 0;
          }
          if (token.type === "flow-collection")
            fixFlowSeqItems(token);
          switch (top.type) {
            case "document":
              top.value = token;
              break;
            case "block-scalar":
              top.props.push(token);
              break;
            case "block-map": {
              const it = top.items[top.items.length - 1];
              if (it.value) {
                top.items.push({ start: [], key: token, sep: [] });
                this.onKeyLine = true;
                return;
              } else if (it.sep) {
                it.value = token;
              } else {
                Object.assign(it, { key: token, sep: [] });
                this.onKeyLine = !it.explicitKey;
                return;
              }
              break;
            }
            case "block-seq": {
              const it = top.items[top.items.length - 1];
              if (it.value)
                top.items.push({ start: [], value: token });
              else
                it.value = token;
              break;
            }
            case "flow-collection": {
              const it = top.items[top.items.length - 1];
              if (!it || it.value)
                top.items.push({ start: [], key: token, sep: [] });
              else if (it.sep)
                it.value = token;
              else
                Object.assign(it, { key: token, sep: [] });
              return;
            }
            /* istanbul ignore next should not happen */
            default:
              yield* this.pop();
              yield* this.pop(token);
          }
          if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
            const last = token.items[token.items.length - 1];
            if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
              if (top.type === "document")
                top.end = last.start;
              else
                top.items.push({ start: last.start });
              token.items.splice(-1, 1);
            }
          }
        }
      }
      *stream() {
        switch (this.type) {
          case "directive-line":
            yield { type: "directive", offset: this.offset, source: this.source };
            return;
          case "byte-order-mark":
          case "space":
          case "comment":
          case "newline":
            yield this.sourceToken;
            return;
          case "doc-mode":
          case "doc-start": {
            const doc = {
              type: "document",
              offset: this.offset,
              start: []
            };
            if (this.type === "doc-start")
              doc.start.push(this.sourceToken);
            this.stack.push(doc);
            return;
          }
        }
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML stream`,
          source: this.source
        };
      }
      *document(doc) {
        if (doc.value)
          return yield* this.lineEnd(doc);
        switch (this.type) {
          case "doc-start": {
            if (findNonEmptyIndex(doc.start) !== -1) {
              yield* this.pop();
              yield* this.step();
            } else
              doc.start.push(this.sourceToken);
            return;
          }
          case "anchor":
          case "tag":
          case "space":
          case "comment":
          case "newline":
            doc.start.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(doc);
        if (bv)
          this.stack.push(bv);
        else {
          yield {
            type: "error",
            offset: this.offset,
            message: `Unexpected ${this.type} token in YAML document`,
            source: this.source
          };
        }
      }
      *scalar(scalar) {
        if (this.type === "map-value-ind") {
          const prev = getPrevProps(this.peek(2));
          const start = getFirstKeyStartProps(prev);
          let sep;
          if (scalar.end) {
            sep = scalar.end;
            sep.push(this.sourceToken);
            delete scalar.end;
          } else
            sep = [this.sourceToken];
          const map = {
            type: "block-map",
            offset: scalar.offset,
            indent: scalar.indent,
            items: [{ start, key: scalar, sep }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map;
        } else
          yield* this.lineEnd(scalar);
      }
      *blockScalar(scalar) {
        switch (this.type) {
          case "space":
          case "comment":
          case "newline":
            scalar.props.push(this.sourceToken);
            return;
          case "scalar":
            scalar.source = this.source;
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine) {
              let nl = this.source.indexOf("\n") + 1;
              while (nl !== 0) {
                this.onNewLine(this.offset + nl);
                nl = this.source.indexOf("\n", nl) + 1;
              }
            }
            yield* this.pop();
            break;
          /* istanbul ignore next should not happen */
          default:
            yield* this.pop();
            yield* this.step();
        }
      }
      *blockMap(map) {
        const it = map.items[map.items.length - 1];
        switch (this.type) {
          case "newline":
            this.onKeyLine = false;
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "space":
          case "comment":
            if (it.value) {
              map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              if (this.atIndentedComment(it.start, map.indent)) {
                const prev = map.items[map.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  map.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
        }
        if (this.indent >= map.indent) {
          const atMapIndent = !this.onKeyLine && this.indent === map.indent;
          const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
          let start = [];
          if (atNextItem && it.sep && !it.value) {
            const nl = [];
            for (let i = 0; i < it.sep.length; ++i) {
              const st = it.sep[i];
              switch (st.type) {
                case "newline":
                  nl.push(i);
                  break;
                case "space":
                  break;
                case "comment":
                  if (st.indent > map.indent)
                    nl.length = 0;
                  break;
                default:
                  nl.length = 0;
              }
            }
            if (nl.length >= 2)
              start = it.sep.splice(nl[1]);
          }
          switch (this.type) {
            case "anchor":
            case "tag":
              if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start });
                this.onKeyLine = true;
              } else if (it.sep) {
                it.sep.push(this.sourceToken);
              } else {
                it.start.push(this.sourceToken);
              }
              return;
            case "explicit-key-ind":
              if (!it.sep && !it.explicitKey) {
                it.start.push(this.sourceToken);
                it.explicitKey = true;
              } else if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start, explicitKey: true });
              } else {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [this.sourceToken], explicitKey: true }]
                });
              }
              this.onKeyLine = true;
              return;
            case "map-value-ind":
              if (it.explicitKey) {
                if (!it.sep) {
                  if (includesToken(it.start, "newline")) {
                    Object.assign(it, { key: null, sep: [this.sourceToken] });
                  } else {
                    const start2 = getFirstKeyStartProps(it.start);
                    this.stack.push({
                      type: "block-map",
                      offset: this.offset,
                      indent: this.indent,
                      items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                    });
                  }
                } else if (it.value) {
                  map.items.push({ start: [], key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start, key: null, sep: [this.sourceToken] }]
                  });
                } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                  const start2 = getFirstKeyStartProps(it.start);
                  const key = it.key;
                  const sep = it.sep;
                  sep.push(this.sourceToken);
                  delete it.key;
                  delete it.sep;
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key, sep }]
                  });
                } else if (start.length > 0) {
                  it.sep = it.sep.concat(start, this.sourceToken);
                } else {
                  it.sep.push(this.sourceToken);
                }
              } else {
                if (!it.sep) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else if (it.value || atNextItem) {
                  map.items.push({ start, key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: [], key: null, sep: [this.sourceToken] }]
                  });
                } else {
                  it.sep.push(this.sourceToken);
                }
              }
              this.onKeyLine = true;
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs = this.flowScalar(this.type);
              if (atNextItem || it.value) {
                map.items.push({ start, key: fs, sep: [] });
                this.onKeyLine = true;
              } else if (it.sep) {
                this.stack.push(fs);
              } else {
                Object.assign(it, { key: fs, sep: [] });
                this.onKeyLine = true;
              }
              return;
            }
            default: {
              const bv = this.startBlockValue(map);
              if (bv) {
                if (bv.type === "block-seq") {
                  if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                    yield* this.pop({
                      type: "error",
                      offset: this.offset,
                      message: "Unexpected block-seq-ind on same line with key",
                      source: this.source
                    });
                    return;
                  }
                } else if (atMapIndent) {
                  map.items.push({ start });
                }
                this.stack.push(bv);
                return;
              }
            }
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *blockSequence(seq) {
        const it = seq.items[seq.items.length - 1];
        switch (this.type) {
          case "newline":
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                seq.items.push({ start: [this.sourceToken] });
            } else
              it.start.push(this.sourceToken);
            return;
          case "space":
          case "comment":
            if (it.value)
              seq.items.push({ start: [this.sourceToken] });
            else {
              if (this.atIndentedComment(it.start, seq.indent)) {
                const prev = seq.items[seq.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  seq.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
          case "anchor":
          case "tag":
            if (it.value || this.indent <= seq.indent)
              break;
            it.start.push(this.sourceToken);
            return;
          case "seq-item-ind":
            if (this.indent !== seq.indent)
              break;
            if (it.value || includesToken(it.start, "seq-item-ind"))
              seq.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
        }
        if (this.indent > seq.indent) {
          const bv = this.startBlockValue(seq);
          if (bv) {
            this.stack.push(bv);
            return;
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *flowCollection(fc) {
        const it = fc.items[fc.items.length - 1];
        if (this.type === "flow-error-end") {
          let top;
          do {
            yield* this.pop();
            top = this.peek(1);
          } while (top?.type === "flow-collection");
        } else if (fc.end.length === 0) {
          switch (this.type) {
            case "comma":
            case "explicit-key-ind":
              if (!it || it.sep)
                fc.items.push({ start: [this.sourceToken] });
              else
                it.start.push(this.sourceToken);
              return;
            case "map-value-ind":
              if (!it || it.value)
                fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              return;
            case "space":
            case "comment":
            case "newline":
            case "anchor":
            case "tag":
              if (!it || it.value)
                fc.items.push({ start: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                it.start.push(this.sourceToken);
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs = this.flowScalar(this.type);
              if (!it || it.value)
                fc.items.push({ start: [], key: fs, sep: [] });
              else if (it.sep)
                this.stack.push(fs);
              else
                Object.assign(it, { key: fs, sep: [] });
              return;
            }
            case "flow-map-end":
            case "flow-seq-end":
              fc.end.push(this.sourceToken);
              return;
          }
          const bv = this.startBlockValue(fc);
          if (bv)
            this.stack.push(bv);
          else {
            yield* this.pop();
            yield* this.step();
          }
        } else {
          const parent = this.peek(2);
          if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
            yield* this.pop();
            yield* this.step();
          } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            fixFlowSeqItems(fc);
            const sep = fc.end.splice(1, fc.end.length);
            sep.push(this.sourceToken);
            const map = {
              type: "block-map",
              offset: fc.offset,
              indent: fc.indent,
              items: [{ start, key: fc, sep }]
            };
            this.onKeyLine = true;
            this.stack[this.stack.length - 1] = map;
          } else {
            yield* this.lineEnd(fc);
          }
        }
      }
      flowScalar(type) {
        if (this.onNewLine) {
          let nl = this.source.indexOf("\n") + 1;
          while (nl !== 0) {
            this.onNewLine(this.offset + nl);
            nl = this.source.indexOf("\n", nl) + 1;
          }
        }
        return {
          type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
      }
      startBlockValue(parent) {
        switch (this.type) {
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return this.flowScalar(this.type);
          case "block-scalar-header":
            return {
              type: "block-scalar",
              offset: this.offset,
              indent: this.indent,
              props: [this.sourceToken],
              source: ""
            };
          case "flow-map-start":
          case "flow-seq-start":
            return {
              type: "flow-collection",
              offset: this.offset,
              indent: this.indent,
              start: this.sourceToken,
              items: [],
              end: []
            };
          case "seq-item-ind":
            return {
              type: "block-seq",
              offset: this.offset,
              indent: this.indent,
              items: [{ start: [this.sourceToken] }]
            };
          case "explicit-key-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            start.push(this.sourceToken);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, explicitKey: true }]
            };
          }
          case "map-value-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, key: null, sep: [this.sourceToken] }]
            };
          }
        }
        return null;
      }
      atIndentedComment(start, indent) {
        if (this.type !== "comment")
          return false;
        if (this.indent <= indent)
          return false;
        return start.every((st) => st.type === "newline" || st.type === "space");
      }
      *documentEnd(docEnd) {
        if (this.type !== "doc-mode") {
          if (docEnd.end)
            docEnd.end.push(this.sourceToken);
          else
            docEnd.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
        }
      }
      *lineEnd(token) {
        switch (this.type) {
          case "comma":
          case "doc-start":
          case "doc-end":
          case "flow-seq-end":
          case "flow-map-end":
          case "map-value-ind":
            yield* this.pop();
            yield* this.step();
            break;
          case "newline":
            this.onKeyLine = false;
          // fallthrough
          case "space":
          case "comment":
          default:
            if (token.end)
              token.end.push(this.sourceToken);
            else
              token.end = [this.sourceToken];
            if (this.type === "newline")
              yield* this.pop();
        }
      }
    };
    exports.Parser = Parser2;
  }
});

// node_modules/yaml/dist/public-api.js
var require_public_api = __commonJS({
  "node_modules/yaml/dist/public-api.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var errors = require_errors();
    var log = require_log();
    var identity = require_identity();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    function parseOptions(options) {
      const prettyErrors = options.prettyErrors !== false;
      const lineCounter$1 = options.lineCounter || prettyErrors && new lineCounter.LineCounter() || null;
      return { lineCounter: lineCounter$1, prettyErrors };
    }
    __name(parseOptions, "parseOptions");
    function parseAllDocuments(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      const docs = Array.from(composer$1.compose(parser$1.parse(source)));
      if (prettyErrors && lineCounter2)
        for (const doc of docs) {
          doc.errors.forEach(errors.prettifyError(source, lineCounter2));
          doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
        }
      if (docs.length > 0)
        return docs;
      return Object.assign([], { empty: true }, composer$1.streamInfo());
    }
    __name(parseAllDocuments, "parseAllDocuments");
    function parseDocument(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      let doc = null;
      for (const _doc of composer$1.compose(parser$1.parse(source), true, source.length)) {
        if (!doc)
          doc = _doc;
        else if (doc.options.logLevel !== "silent") {
          doc.errors.push(new errors.YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
          break;
        }
      }
      if (prettyErrors && lineCounter2) {
        doc.errors.forEach(errors.prettifyError(source, lineCounter2));
        doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
      }
      return doc;
    }
    __name(parseDocument, "parseDocument");
    function parse(src, reviver, options) {
      let _reviver = void 0;
      if (typeof reviver === "function") {
        _reviver = reviver;
      } else if (options === void 0 && reviver && typeof reviver === "object") {
        options = reviver;
      }
      const doc = parseDocument(src, options);
      if (!doc)
        return null;
      doc.warnings.forEach((warning) => log.warn(doc.options.logLevel, warning));
      if (doc.errors.length > 0) {
        if (doc.options.logLevel !== "silent")
          throw doc.errors[0];
        else
          doc.errors = [];
      }
      return doc.toJS(Object.assign({ reviver: _reviver }, options));
    }
    __name(parse, "parse");
    function stringify(value, replacer, options) {
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
      }
      if (typeof options === "string")
        options = options.length;
      if (typeof options === "number") {
        const indent = Math.round(options);
        options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
      }
      if (value === void 0) {
        const { keepUndefined } = options ?? replacer ?? {};
        if (!keepUndefined)
          return void 0;
      }
      if (identity.isDocument(value) && !_replacer)
        return value.toString(options);
      return new Document.Document(value, _replacer, options).toString(options);
    }
    __name(stringify, "stringify");
    exports.parse = parse;
    exports.parseAllDocuments = parseAllDocuments;
    exports.parseDocument = parseDocument;
    exports.stringify = stringify;
  }
});

// node_modules/yaml/dist/index.js
var require_dist = __commonJS({
  "node_modules/yaml/dist/index.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var Schema = require_Schema();
    var errors = require_errors();
    var Alias = require_Alias();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var cst = require_cst();
    var lexer = require_lexer();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    var publicApi = require_public_api();
    var visit = require_visit();
    exports.Composer = composer.Composer;
    exports.Document = Document.Document;
    exports.Schema = Schema.Schema;
    exports.YAMLError = errors.YAMLError;
    exports.YAMLParseError = errors.YAMLParseError;
    exports.YAMLWarning = errors.YAMLWarning;
    exports.Alias = Alias.Alias;
    exports.isAlias = identity.isAlias;
    exports.isCollection = identity.isCollection;
    exports.isDocument = identity.isDocument;
    exports.isMap = identity.isMap;
    exports.isNode = identity.isNode;
    exports.isPair = identity.isPair;
    exports.isScalar = identity.isScalar;
    exports.isSeq = identity.isSeq;
    exports.Pair = Pair.Pair;
    exports.Scalar = Scalar.Scalar;
    exports.YAMLMap = YAMLMap.YAMLMap;
    exports.YAMLSeq = YAMLSeq.YAMLSeq;
    exports.CST = cst;
    exports.Lexer = lexer.Lexer;
    exports.LineCounter = lineCounter.LineCounter;
    exports.Parser = parser.Parser;
    exports.parse = publicApi.parse;
    exports.parseAllDocuments = publicApi.parseAllDocuments;
    exports.parseDocument = publicApi.parseDocument;
    exports.stringify = publicApi.stringify;
    exports.visit = visit.visit;
    exports.visitAsync = visit.visitAsync;
  }
});

// src/action.ts
import { randomBytes } from "node:crypto";
import {
  closeSync,
  constants as fsConstants2,
  fstatSync,
  lstatSync as lstatSync2,
  openSync,
  readSync,
  realpathSync as realpathSync2,
  writeSync
} from "node:fs";
import path2 from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// src/adapters/git.ts
import { execFile } from "node:child_process";
import {
  accessSync,
  constants as fsConstants,
  lstatSync,
  realpathSync,
  statSync
} from "node:fs";
import path from "node:path";

// src/core/limits.ts
var MAX_FILE_BYTES = 26214400;
var MAX_TOTAL_BYTES = 67108864;
var MAX_LOCKFILES = 50;
var MAX_POLICY_FILES = 500;
var MAX_GIT_TIMEOUT_MS = 1e4;
var MAX_DEPTH = 64;
var MAX_ENTRIES = 1e5;
var MAX_SCALAR_BYTES = 1048576;
var LIMITS = Object.freeze({
  MAX_FILE_BYTES,
  MAX_TOTAL_BYTES,
  MAX_LOCKFILES,
  MAX_POLICY_FILES,
  MAX_GIT_TIMEOUT_MS,
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_SCALAR_BYTES
});
function isNonNegativeSafeInt(value) {
  return Number.isSafeInteger(value) && value >= 0;
}
__name(isNonNegativeSafeInt, "isNonNegativeSafeInt");
function checkFileSize(bytes, maxBytes = MAX_FILE_BYTES) {
  if (!isNonNegativeSafeInt(maxBytes)) {
    return {
      ok: false,
      code: "LIMIT_FILE_TOO_LARGE",
      message: "Invalid maximum file byte limit"
    };
  }
  if (!isNonNegativeSafeInt(bytes)) {
    return {
      ok: false,
      code: "LIMIT_FILE_TOO_LARGE",
      message: "Invalid file byte size"
    };
  }
  if (bytes > maxBytes) {
    return {
      ok: false,
      code: "LIMIT_FILE_TOO_LARGE",
      message: `File size ${bytes} bytes exceeds limit of ${maxBytes} bytes`
    };
  }
  return { ok: true };
}
__name(checkFileSize, "checkFileSize");
function checkScalarBytes(value, maxBytes = MAX_SCALAR_BYTES) {
  const byteLength2 = Buffer.byteLength(value, "utf8");
  if (!isNonNegativeSafeInt(maxBytes)) {
    return {
      ok: false,
      code: "LIMIT_SCALAR_TOO_LARGE",
      byteLength: byteLength2,
      message: "Invalid maximum scalar byte limit"
    };
  }
  if (byteLength2 > maxBytes) {
    return {
      ok: false,
      code: "LIMIT_SCALAR_TOO_LARGE",
      byteLength: byteLength2,
      message: `Scalar size ${byteLength2} UTF-8 bytes exceeds limit of ${maxBytes} bytes`
    };
  }
  return { ok: true, byteLength: byteLength2 };
}
__name(checkScalarBytes, "checkScalarBytes");
var BudgetTracker = class {
  static {
    __name(this, "BudgetTracker");
  }
  #maxLockfiles;
  #maxPolicyFiles;
  #maxTotalBytes;
  #lockfilesUsed = 0;
  #policyFilesUsed = 0;
  #bytesUsed = 0;
  constructor(options) {
    const maxLockfiles = options?.maxLockfiles ?? MAX_LOCKFILES;
    const maxPolicyFiles = options?.maxPolicyFiles ?? MAX_POLICY_FILES;
    const maxTotalBytes = options?.maxTotalBytes ?? MAX_TOTAL_BYTES;
    if (!isNonNegativeSafeInt(maxLockfiles) || !isNonNegativeSafeInt(maxPolicyFiles) || !isNonNegativeSafeInt(maxTotalBytes)) {
      throw new RangeError("BudgetTracker limits must be non-negative safe integers");
    }
    this.#maxLockfiles = maxLockfiles;
    this.#maxPolicyFiles = maxPolicyFiles;
    this.#maxTotalBytes = maxTotalBytes;
  }
  get lockfilesUsed() {
    return this.#lockfilesUsed;
  }
  get policyFilesUsed() {
    return this.#policyFilesUsed;
  }
  get bytesUsed() {
    return this.#bytesUsed;
  }
  get remainingBytes() {
    return this.#maxTotalBytes - this.#bytesUsed;
  }
  get maxLockfiles() {
    return this.#maxLockfiles;
  }
  get maxPolicyFiles() {
    return this.#maxPolicyFiles;
  }
  get maxTotalBytes() {
    return this.#maxTotalBytes;
  }
  consumeLockfile() {
    if (this.#lockfilesUsed >= this.#maxLockfiles) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: `Lockfile count exceeds limit of ${this.#maxLockfiles}`
      };
    }
    this.#lockfilesUsed += 1;
    return { ok: true };
  }
  consumePolicyFile() {
    if (this.#policyFilesUsed >= this.#maxPolicyFiles) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: `Policy file count exceeds limit of ${this.#maxPolicyFiles}`
      };
    }
    this.#policyFilesUsed += 1;
    return { ok: true };
  }
  consumeBytes(bytes) {
    if (!isNonNegativeSafeInt(bytes)) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: "Invalid byte count for aggregate budget"
      };
    }
    if (bytes > this.#maxTotalBytes - this.#bytesUsed) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: `Aggregate byte budget exceeds limit of ${this.#maxTotalBytes} bytes`
      };
    }
    this.#bytesUsed += bytes;
    return { ok: true };
  }
};

// src/core/canonical.ts
var DEFAULT_PORTS = /* @__PURE__ */ new Map([
  ["https", 443],
  ["http", 80],
  ["git+https", 443],
  ["git+http", 80],
  ["ssh", 22],
  ["git+ssh", 22],
  ["git", 9418]
]);
var GIT_SCHEMES = /* @__PURE__ */ new Set([
  "git",
  "git+https",
  "git+http",
  "git+ssh",
  "ssh"
]);
var CASE_INSENSITIVE_GIT_HOSTS = /* @__PURE__ */ new Set([
  "github.com",
  "codeload.github.com",
  "gitlab.com",
  "bitbucket.org"
]);
var SRI_ALGORITHMS = /* @__PURE__ */ new Set([
  "sha512",
  "sha384",
  "sha256",
  "sha1"
]);
var STRONG_SRI_ALGORITHMS = /* @__PURE__ */ new Set([
  "sha512",
  "sha384",
  "sha256"
]);
var FATAL_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
var CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
var DIGITS_ONLY_RE = /^\d+$/;
var DRIVE_ABSOLUTE_RE = /^[A-Za-z]:\//;
var DRIVE_RELATIVE_RE = /^[A-Za-z]:/;
var FILE_PREFIX_RE = /^file:/i;
var MAX_GLOB_WORK = 5e6;
function compareCodePoint(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
__name(compareCodePoint, "compareCodePoint");
function hasControlOrWhitespace(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 32 || code === 127) return true;
  }
  return false;
}
__name(hasControlOrWhitespace, "hasControlOrWhitespace");
function hasLoneSurrogate(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 55296 && code <= 56319) {
      if (i + 1 >= value.length) return true;
      const next = value.charCodeAt(i + 1);
      if (next < 56320 || next > 57343) return true;
      i += 1;
    } else if (code >= 56320 && code <= 57343) {
      return true;
    }
  }
  return false;
}
__name(hasLoneSurrogate, "hasLoneSurrogate");
function normalizeHostname(rawHost) {
  if (rawHost.length === 0 || rawHost.includes("\\") || rawHost.includes("%") || hasControlOrWhitespace(rawHost)) {
    return null;
  }
  let parsedHost;
  try {
    parsedHost = new URL(`https://${rawHost}`);
  } catch {
    return null;
  }
  if (parsedHost.pathname !== "/" || parsedHost.search !== "" || parsedHost.hash !== "" || parsedHost.username !== "" || parsedHost.password !== "" || parsedHost.port !== "") {
    return null;
  }
  let hostname = parsedHost.hostname.toLowerCase();
  if (hostname.endsWith(".")) {
    hostname = hostname.slice(0, -1);
  }
  if (hostname.length === 0 || hostname.endsWith(".")) {
    return null;
  }
  return hostname;
}
__name(normalizeHostname, "normalizeHostname");
function parsePort(portText, defaultPort) {
  if (portText === "") return defaultPort;
  if (!DIGITS_ONLY_RE.test(portText)) return null;
  const parsed = Number(portText);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 65535) return null;
  return parsed;
}
__name(parsePort, "parsePort");
function isValidQueryEncoding(search) {
  if (search.length <= 1) return true;
  const query = search.slice(1);
  let i = 0;
  while (i < query.length) {
    if (query.charCodeAt(i) !== 37) {
      i += 1;
      continue;
    }
    const bytes = [];
    while (i < query.length && query.charCodeAt(i) === 37) {
      if (i + 2 >= query.length) return false;
      const hi = hexValue(query.charCodeAt(i + 1));
      const lo = hexValue(query.charCodeAt(i + 2));
      if (hi === -1 || lo === -1) return false;
      const byte = hi << 4 | lo;
      if (byte === 0) return false;
      bytes.push(byte);
      i += 3;
    }
    try {
      FATAL_UTF8_DECODER.decode(Uint8Array.from(bytes));
    } catch {
      return false;
    }
  }
  return true;
}
__name(isValidQueryEncoding, "isValidQueryEncoding");
function formatSortedQuery(searchParams, redactValues) {
  const entries = [...searchParams.entries()];
  if (entries.length === 0) return "";
  entries.sort(([k1, v1], [k2, v2]) => compareCodePoint(k1, k2) || compareCodePoint(v1, v2));
  return "?" + entries.map(
    ([k, v]) => redactValues ? `${encodeURIComponent(k)}=<redacted>` : `${encodeURIComponent(k)}=${encodeURIComponent(v)}`
  ).join("&");
}
__name(formatSortedQuery, "formatSortedQuery");
function isValidPkgSegment(segment) {
  if (segment.length === 0 || segment === "." || segment === "..") return false;
  if (segment.includes("/") || segment.includes("\\") || segment.includes("%") || CONTROL_CHAR_RE.test(segment)) {
    return false;
  }
  return true;
}
__name(isValidPkgSegment, "isValidPkgSegment");
function classifyRegistryTarball(scheme, pathname) {
  if (scheme !== "https" || !pathname.startsWith("/")) return null;
  const sepIdx = pathname.lastIndexOf("/-/");
  if (sepIdx <= 0) return null;
  const after = pathname.slice(sepIdx + 3);
  if (after.includes("/") || after.length <= 4 || !after.endsWith(".tgz")) return null;
  const segments = pathname.slice(1, sepIdx).split("/");
  if (segments.length === 0 || segments.some((s) => s.length === 0)) return null;
  const last = segments[segments.length - 1];
  if (last.startsWith("@")) {
    const lowerLast = last.toLowerCase();
    const encIdx = lowerLast.indexOf("%2f");
    if (encIdx <= 1) return null;
    if (lowerLast.indexOf("%2f", encIdx + 3) !== -1) return null;
    const scopePart = last.slice(0, encIdx);
    const namePart = last.slice(encIdx + 3);
    if (!isValidPkgSegment(scopePart) || !isValidPkgSegment(namePart) || namePart.startsWith("@")) {
      return null;
    }
    return `${scopePart}/${namePart}`;
  }
  if (segments.length >= 2) {
    const prev = segments[segments.length - 2];
    if (prev.startsWith("@")) {
      if (prev.length <= 1 || !isValidPkgSegment(prev) || !isValidPkgSegment(last) || last.startsWith("@")) {
        return null;
      }
      return `${prev}/${last}`;
    }
  }
  if (!isValidPkgSegment(last)) return null;
  return last;
}
__name(classifyRegistryTarball, "classifyRegistryTarball");
function stripDotGit(segment) {
  return segment.length > 4 && segment.endsWith(".git") ? segment.slice(0, -4) : segment;
}
__name(stripDotGit, "stripDotGit");
function extractGitRepoKey(hostname, hostPort, pathname) {
  const rawPath = pathname.startsWith("/") ? pathname.slice(1) : pathname;
  if (rawPath.length === 0) return null;
  if (hostname === "github.com" || hostname === "codeload.github.com" || hostname === "bitbucket.org") {
    const segs = rawPath.split("/");
    if (segs.length < 2 || segs[0].length === 0 || segs[1].length === 0) return null;
    const owner = segs[0].toLowerCase();
    const repo = stripDotGit(segs[1].toLowerCase());
    return `${hostPort}/${owner}/${repo}`;
  }
  if (hostname === "gitlab.com") {
    const sepIdx = rawPath.indexOf("/-/");
    const repoSlice = sepIdx === -1 ? rawPath : rawPath.slice(0, sepIdx);
    const segs = repoSlice.split("/");
    if (segs.length < 2 || segs.some((s) => s.length === 0)) return null;
    const lowerSegs = segs.map((s) => s.toLowerCase());
    lowerSegs[lowerSegs.length - 1] = stripDotGit(lowerSegs[lowerSegs.length - 1]);
    return `${hostPort}/${lowerSegs.join("/")}`;
  }
  let hasNonSlash = false;
  for (let i = 0; i < rawPath.length; i += 1) {
    if (rawPath.charCodeAt(i) !== 47) {
      hasNonSlash = true;
      break;
    }
  }
  if (!hasNonSlash) return null;
  const lastSlash = rawPath.lastIndexOf("/");
  const lastSeg = rawPath.slice(lastSlash + 1);
  const stripped = lastSeg.length > 4 && lastSeg.endsWith(".git") ? rawPath.slice(0, -4) : rawPath;
  return `${hostPort}/${stripped}`;
}
__name(extractGitRepoKey, "extractGitRepoKey");
function canonicalizeUrl(raw, options) {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (raw.length === 0 || raw !== raw.trim() || hasControlOrWhitespace(raw) || hasLoneSurrogate(raw)) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL" };
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL" };
  }
  const scheme = parsed.protocol.slice(0, -1).toLowerCase();
  const defaultPort = DEFAULT_PORTS.get(scheme);
  if (defaultPort === void 0) {
    return { ok: false, code: "INVALID_URL", reason: "Unsupported URL scheme" };
  }
  if (!raw.slice(scheme.length + 1).startsWith("//")) {
    return { ok: false, code: "INVALID_URL", reason: "URL must include authority" };
  }
  const afterSlashes = raw.slice(scheme.length + 3);
  if (afterSlashes.startsWith("/") || afterSlashes.startsWith("\\")) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL authority" };
  }
  let authorityEnd = afterSlashes.length;
  for (const delim of ["/", "?", "#"]) {
    const idx = afterSlashes.indexOf(delim);
    if (idx !== -1 && idx < authorityEnd) authorityEnd = idx;
  }
  const rawAuthority = afterSlashes.slice(0, authorityEnd);
  if (rawAuthority.length === 0 || rawAuthority.includes("\\")) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL authority" };
  }
  const lastAt = rawAuthority.lastIndexOf("@");
  const rawHostPort = lastAt === -1 ? rawAuthority : rawAuthority.slice(lastAt + 1);
  if (rawHostPort.length === 0 || rawHostPort.includes("%")) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL hostname" };
  }
  let hostInput = parsed.hostname;
  if (GIT_SCHEMES.has(scheme) && hostInput.includes("%")) {
    const decodedHost = decodePercentOnce(hostInput);
    if (!decodedHost.ok) {
      return { ok: false, code: "INVALID_URL", reason: "Invalid URL hostname" };
    }
    hostInput = decodedHost.value;
  }
  const hostname = normalizeHostname(hostInput);
  if (hostname === null) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL hostname" };
  }
  const effectivePort = parsePort(parsed.port, defaultPort);
  if (effectivePort === null) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL port" };
  }
  if (!isValidQueryEncoding(parsed.search)) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL query encoding" };
  }
  const hostPort = `${hostname}:${effectivePort}`;
  const pathQuery = `${parsed.pathname}${formatSortedQuery(parsed.searchParams, false)}`;
  const nonDefaultPort = effectivePort === defaultPort ? "" : `:${effectivePort}`;
  const redactedQuery = formatSortedQuery(parsed.searchParams, true);
  const publicUrl = `${scheme}://${hostname}${nonDefaultPort}${parsed.pathname}${redactedQuery}`;
  const registryPkg = classifyRegistryTarball(scheme, parsed.pathname);
  const isStandardRegistryTarball = registryPkg !== null;
  const isGitHosted = GIT_SCHEMES.has(scheme) || CASE_INSENSITIVE_GIT_HOSTS.has(hostname) || options?.gitHosted === true;
  const gitRepoKey = isGitHosted ? extractGitRepoKey(hostname, hostPort, parsed.pathname) : null;
  return {
    ok: true,
    value: {
      scheme,
      hostname,
      effectivePort,
      hostPort,
      pathQuery,
      publicUrl,
      registryPkg,
      isStandardRegistryTarball,
      isGitHosted,
      gitRepoKey
    }
  };
}
__name(canonicalizeUrl, "canonicalizeUrl");
function canonicalizeAllowHost(raw) {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (raw.length === 0 || raw !== raw.trim() || hasLoneSurrogate(raw) || raw.includes("*") || raw.includes("://") || raw.includes("/") || raw.includes("?") || raw.includes("#") || raw.includes("@") || raw.includes("\\") || raw.includes("%") || hasControlOrWhitespace(raw)) {
    return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host value" };
  }
  let hostPart;
  let portPart = "";
  if (raw.startsWith("[")) {
    const closeIdx = raw.indexOf("]");
    if (closeIdx === -1) {
      return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid IPv6 allow-host" };
    }
    hostPart = raw.slice(0, closeIdx + 1);
    const rest = raw.slice(closeIdx + 1);
    if (rest.length > 0) {
      if (!rest.startsWith(":")) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
      }
      portPart = rest.slice(1);
      if (portPart.length === 0) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
      }
    }
  } else {
    const colonIdx = raw.indexOf(":");
    if (colonIdx !== -1) {
      if (raw.indexOf(":", colonIdx + 1) !== -1) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host format" };
      }
      hostPart = raw.slice(0, colonIdx);
      portPart = raw.slice(colonIdx + 1);
      if (portPart.length === 0) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
      }
    } else {
      hostPart = raw;
    }
  }
  const hostname = normalizeHostname(hostPart);
  if (hostname === null || hostname.includes("*") || hostname.includes("/") || hostname.includes("?") || hostname.includes("#") || hostname.includes("@") || hostname.includes("\\") || hostname.includes("%") || hasControlOrWhitespace(hostname)) {
    return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host hostname" };
  }
  const port = parsePort(portPart, 443);
  if (port === null) {
    return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
  }
  return { ok: true, hostPort: `${hostname}:${port}` };
}
__name(canonicalizeAllowHost, "canonicalizeAllowHost");
function hexValue(code) {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 65 && code <= 70) return code - 55;
  if (code >= 97 && code <= 102) return code - 87;
  return -1;
}
__name(hexValue, "hexValue");
function decodePercentOnce(input) {
  if (!input.includes("%")) return { ok: true, value: input };
  let out = "";
  let i = 0;
  while (i < input.length) {
    if (input.charCodeAt(i) !== 37) {
      out += input[i];
      i += 1;
      continue;
    }
    const bytes = [];
    while (i < input.length && input.charCodeAt(i) === 37) {
      if (i + 2 >= input.length) {
        return { ok: false, reason: "Malformed percent-encoding in local path" };
      }
      const hi = hexValue(input.charCodeAt(i + 1));
      const lo = hexValue(input.charCodeAt(i + 2));
      if (hi === -1 || lo === -1) {
        return { ok: false, reason: "Malformed percent-encoding in local path" };
      }
      const byte = hi << 4 | lo;
      if (byte === 0) {
        return { ok: false, reason: "Null byte in local path" };
      }
      bytes.push(byte);
      i += 3;
    }
    let decoded;
    try {
      decoded = FATAL_UTF8_DECODER.decode(Uint8Array.from(bytes));
    } catch {
      return { ok: false, reason: "Invalid UTF-8 in percent-encoded local path" };
    }
    if (CONTROL_CHAR_RE.test(decoded)) {
      return { ok: false, reason: "Control character in local path" };
    }
    out += decoded;
  }
  return { ok: true, value: out };
}
__name(decodePercentOnce, "decodePercentOnce");
function normalizeLockfileDir(lockfileDir) {
  if (lockfileDir.length === 0) return [];
  if (CONTROL_CHAR_RE.test(lockfileDir)) return null;
  const norm = lockfileDir.replaceAll("\\", "/");
  if (norm.startsWith("/") || DRIVE_RELATIVE_RE.test(norm)) return null;
  const stack = [];
  for (const seg of norm.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") return null;
    stack.push(seg);
  }
  if (stack.length > 0 && DRIVE_RELATIVE_RE.test(stack.join("/"))) return null;
  return stack;
}
__name(normalizeLockfileDir, "normalizeLockfileDir");
function classifyNormalizedLocalPath(candidate, baseStack) {
  const norm = candidate.replaceAll("\\", "/");
  if (norm.startsWith("///")) return { kind: "unsafe_escape", reason: "posix_absolute" };
  if (norm.startsWith("//")) return { kind: "unsafe_escape", reason: "unc_path" };
  if (norm.startsWith("/")) return { kind: "unsafe_escape", reason: "posix_absolute" };
  if (DRIVE_ABSOLUTE_RE.test(norm)) {
    return { kind: "unsafe_escape", reason: "windows_drive_absolute" };
  }
  if (DRIVE_RELATIVE_RE.test(norm)) {
    return { kind: "unsafe_escape", reason: "windows_drive_relative" };
  }
  if (baseStack === null) {
    return { kind: "unknown", reason: "Invalid lockfile directory" };
  }
  const stack = [...baseStack];
  for (const seg of norm.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (stack.length === 0) {
        return { kind: "unsafe_escape", reason: "escapes_repo_root" };
      }
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  const normalizedPath = stack.length === 0 ? "." : stack.join("/");
  if (DRIVE_ABSOLUTE_RE.test(normalizedPath)) {
    return { kind: "unsafe_escape", reason: "windows_drive_absolute" };
  }
  if (DRIVE_RELATIVE_RE.test(normalizedPath)) {
    return { kind: "unsafe_escape", reason: "windows_drive_relative" };
  }
  return { kind: "within_repo", normalizedPath };
}
__name(classifyNormalizedLocalPath, "classifyNormalizedLocalPath");
function detectEscapeReason(candidate, baseStack) {
  const res = classifyNormalizedLocalPath(candidate, baseStack);
  return res.kind === "unsafe_escape" ? res.reason : null;
}
__name(detectEscapeReason, "detectEscapeReason");
function canonicalizeLocalPath(raw, lockfileDir = "") {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { kind: "unknown", code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (raw.length === 0 || CONTROL_CHAR_RE.test(raw)) {
    return { kind: "unknown", reason: "Invalid local path" };
  }
  const stripped = FILE_PREFIX_RE.test(raw) ? raw.slice(5) : raw;
  if (stripped.length === 0) {
    return { kind: "unknown", reason: "Empty local path" };
  }
  const baseStack = normalizeLockfileDir(lockfileDir);
  const pass1 = decodePercentOnce(stripped);
  if (!pass1.ok) {
    const escape = detectEscapeReason(stripped, baseStack);
    return escape !== null ? { kind: "unsafe_escape", reason: escape } : { kind: "unknown", reason: pass1.reason };
  }
  const pass2 = decodePercentOnce(pass1.value);
  if (!pass2.ok) {
    const escape = detectEscapeReason(pass1.value, baseStack);
    return escape !== null ? { kind: "unsafe_escape", reason: escape } : { kind: "unknown", reason: pass2.reason };
  }
  if (pass2.value !== pass1.value) {
    const esc1 = detectEscapeReason(pass1.value, baseStack);
    const esc2 = detectEscapeReason(pass2.value, baseStack);
    if (esc1 !== null || esc2 !== null) {
      return { kind: "unsafe_escape", reason: "double_encoded_escape" };
    }
    return { kind: "unknown", reason: "Double percent-encoded local path" };
  }
  return classifyNormalizedLocalPath(pass1.value, baseStack);
}
__name(canonicalizeLocalPath, "canonicalizeLocalPath");
function isBase64DataChar(code) {
  return code >= 65 && code <= 90 || // A-Z
  code >= 97 && code <= 122 || // a-z
  code >= 48 && code <= 57 || // 0-9
  code === 43 || // +
  code === 47;
}
__name(isBase64DataChar, "isBase64DataChar");
function isValidSriDigest(digest) {
  if (digest.length === 0) return false;
  let seenPad = false;
  let hasDataChar = false;
  for (let i = 0; i < digest.length; i += 1) {
    const code = digest.charCodeAt(i);
    if (code === 61) {
      if (!hasDataChar) return false;
      seenPad = true;
    } else if (!seenPad && isBase64DataChar(code)) {
      hasDataChar = true;
    } else {
      return false;
    }
  }
  return hasDataChar;
}
__name(isValidSriDigest, "isValidSriDigest");
function normalizeSriEntries(entries) {
  const sorted = [...entries].sort(
    (a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest)
  );
  const deduped = [];
  for (const entry of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev !== void 0 && prev.alg === entry.alg && prev.digest === entry.digest) {
      continue;
    }
    deduped.push({ alg: entry.alg, digest: entry.digest });
  }
  return deduped;
}
__name(normalizeSriEntries, "normalizeSriEntries");
function isAsciiWhitespace(code) {
  return code === 32 || code === 9 || code === 10 || code === 12 || code === 13;
}
__name(isAsciiWhitespace, "isAsciiWhitespace");
function splitAsciiWhitespace(raw) {
  const tokens = [];
  let i = 0;
  while (i < raw.length) {
    while (i < raw.length && isAsciiWhitespace(raw.charCodeAt(i))) {
      i += 1;
    }
    if (i >= raw.length) break;
    const start = i;
    while (i < raw.length && !isAsciiWhitespace(raw.charCodeAt(i))) {
      i += 1;
    }
    tokens.push(raw.slice(start, i));
  }
  return tokens;
}
__name(splitAsciiWhitespace, "splitAsciiWhitespace");
function canonicalizeSriSet(raw) {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  const tokens = splitAsciiWhitespace(raw);
  if (tokens.length === 0) {
    return { ok: false, code: "INVALID_SRI", reason: "Empty integrity value" };
  }
  const parsed = [];
  for (const token of tokens) {
    const dashIdx = token.indexOf("-");
    if (dashIdx <= 0) {
      return { ok: false, code: "INVALID_SRI", reason: "Malformed SRI token" };
    }
    const alg = token.slice(0, dashIdx).toLowerCase();
    if (!SRI_ALGORITHMS.has(alg)) {
      return { ok: false, code: "INVALID_SRI", reason: "Unsupported SRI algorithm" };
    }
    const digest = token.slice(dashIdx + 1);
    if (!isValidSriDigest(digest)) {
      return { ok: false, code: "INVALID_SRI", reason: "Malformed SRI digest" };
    }
    parsed.push({ alg, digest });
  }
  return { ok: true, value: normalizeSriEntries(parsed) };
}
__name(canonicalizeSriSet, "canonicalizeSriSet");
function sriSetsEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (left.alg !== right.alg || left.digest !== right.digest) return false;
  }
  return true;
}
__name(sriSetsEqual, "sriSetsEqual");
function compareSriSets(base, head) {
  const b = normalizeSriEntries(base);
  const h = normalizeSriEntries(head);
  if (b.length > 0 && h.length === 0) return "removed_all";
  if (sriSetsEqual(b, h)) return "identical";
  const bHasSha512 = b.some((e) => e.alg === "sha512");
  if (bHasSha512) {
    const bStrong = b.filter((e) => STRONG_SRI_ALGORITHMS.has(e.alg));
    const hStrong = h.filter((e) => STRONG_SRI_ALGORITHMS.has(e.alg));
    if (sriSetsEqual(bStrong, hStrong)) {
      const hSha1Digests = new Set(h.filter((e) => e.alg === "sha1").map((e) => e.digest));
      const bSha1 = b.filter((e) => e.alg === "sha1");
      if (bSha1.every((e) => hSha1Digests.has(e.digest)) && hSha1Digests.size > bSha1.length) {
        return "weak_append_only";
      }
    }
    if (h.length > 0 && h.every((e) => e.alg === "sha1")) {
      return "downgraded_to_sha1";
    }
  }
  return "changed";
}
__name(compareSriSets, "compareSriSets");
function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || proto === Object.prototype;
}
__name(isPlainObject, "isPlainObject");
function validateBinCommandName(name) {
  if (name.length === 0 || name === "." || name === "..") return false;
  if (name.includes("/") || name.includes("\\") || CONTROL_CHAR_RE.test(name)) return false;
  return checkScalarBytes(name, MAX_SCALAR_BYTES).ok;
}
__name(validateBinCommandName, "validateBinCommandName");
function stripScope(effectiveName) {
  if (effectiveName.startsWith("@")) {
    const slashIdx = effectiveName.indexOf("/");
    return slashIdx === -1 ? "" : effectiveName.slice(slashIdx + 1);
  }
  return effectiveName;
}
__name(stripScope, "stripScope");
function normalizePosixRelPath(rawPath) {
  const sizeCheck = checkScalarBytes(rawPath, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (rawPath.length === 0 || CONTROL_CHAR_RE.test(rawPath)) {
    return { ok: false, code: "INVALID_BIN", reason: "Invalid bin target path" };
  }
  const norm = rawPath.replaceAll("\\", "/");
  if (norm.startsWith("/") || DRIVE_RELATIVE_RE.test(norm)) {
    return { ok: false, code: "INVALID_BIN", reason: "Bin target path must be relative" };
  }
  const stack = [];
  for (const seg of norm.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (stack.length === 0) {
        return { ok: false, code: "INVALID_BIN", reason: "Bin target path escapes package root" };
      }
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  if (stack.length === 0) {
    return { ok: false, code: "INVALID_BIN", reason: "Bin target path cannot be empty" };
  }
  const normalized = stack.join("/");
  if (DRIVE_RELATIVE_RE.test(normalized)) {
    return { ok: false, code: "INVALID_BIN", reason: "Bin target path must be relative" };
  }
  return { ok: true, value: normalized };
}
__name(normalizePosixRelPath, "normalizePosixRelPath");
function canonicalizeBin(bin, effectiveName) {
  const map = /* @__PURE__ */ Object.create(null);
  if (typeof bin === "string") {
    const cmdName = stripScope(effectiveName);
    if (!validateBinCommandName(cmdName)) {
      return { ok: false, code: "INVALID_BIN", reason: "Invalid bin command name" };
    }
    const target = normalizePosixRelPath(bin);
    if (!target.ok) return target;
    map[cmdName] = target.value;
    return { ok: true, value: map };
  }
  if (isPlainObject(bin)) {
    const keys = Object.keys(bin).sort(compareCodePoint);
    for (const key of keys) {
      if (!validateBinCommandName(key)) {
        return { ok: false, code: "INVALID_BIN", reason: "Invalid bin command name" };
      }
      const val = bin[key];
      if (typeof val !== "string") {
        return { ok: false, code: "INVALID_BIN", reason: "Bin target must be a string" };
      }
      const target = normalizePosixRelPath(val);
      if (!target.ok) return target;
      map[key] = target.value;
    }
    return { ok: true, value: map };
  }
  return { ok: false, code: "INVALID_BIN", reason: "Invalid bin field type" };
}
__name(canonicalizeBin, "canonicalizeBin");
function canonicalizeNestedTree(obj, options) {
  const maxDepth = options?.maxDepth ?? MAX_DEPTH;
  const maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  const maxScalarBytes = options?.maxScalarBytes ?? MAX_SCALAR_BYTES;
  const ancestors = /* @__PURE__ */ new Set();
  let entryCount = 0;
  function visit(value, depth) {
    entryCount += 1;
    if (entryCount > maxEntries) {
      return {
        ok: false,
        code: "LIMIT_ENTRIES_EXCEEDED",
        reason: `Nested tree exceeds limit of ${maxEntries} entries`
      };
    }
    if (value === null || typeof value === "boolean") {
      return { ok: true, tree: value, serialized: value === null ? "null" : String(value) };
    }
    if (typeof value === "string") {
      const sizeCheck = checkScalarBytes(value, maxScalarBytes);
      if (!sizeCheck.ok) {
        return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
      }
      return { ok: true, tree: value, serialized: JSON.stringify(value) };
    }
    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        return { ok: false, code: "INVALID_TREE", reason: "Non-finite number in nested tree" };
      }
      const normalized = Object.is(value, -0) ? 0 : value;
      return { ok: true, tree: normalized, serialized: String(normalized) };
    }
    if (typeof value !== "object") {
      return { ok: false, code: "INVALID_TREE", reason: "Unsupported value type in nested tree" };
    }
    if (depth >= maxDepth) {
      return {
        ok: false,
        code: "LIMIT_DEPTH_EXCEEDED",
        reason: `Nested tree exceeds maximum depth of ${maxDepth}`
      };
    }
    if (ancestors.has(value)) {
      return { ok: false, code: "INVALID_TREE", reason: "Circular reference in nested tree" };
    }
    ancestors.add(value);
    try {
      if (Array.isArray(value)) {
        const treeArr = [];
        const serParts = [];
        for (const item of value) {
          const child = visit(item, depth + 1);
          if (!child.ok) return child;
          treeArr.push(child.tree);
          serParts.push(child.serialized);
        }
        return { ok: true, tree: treeArr, serialized: `[${serParts.join(",")}]` };
      }
      if (value instanceof Map) {
        const pairs = [];
        for (const [k, v] of value.entries()) {
          if (typeof k !== "string") {
            return { ok: false, code: "INVALID_TREE", reason: "Non-string Map key in nested tree" };
          }
          pairs.push([k, v]);
        }
        pairs.sort(([k1], [k2]) => compareCodePoint(k1, k2));
        const treeObj = /* @__PURE__ */ Object.create(null);
        const serParts = [];
        for (const [k, v] of pairs) {
          const keyCheck = checkScalarBytes(k, maxScalarBytes);
          if (!keyCheck.ok) {
            return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: keyCheck.message };
          }
          const child = visit(v, depth + 1);
          if (!child.ok) return child;
          treeObj[k] = child.tree;
          serParts.push(`${JSON.stringify(k)}:${child.serialized}`);
        }
        return { ok: true, tree: treeObj, serialized: `{${serParts.join(",")}}` };
      }
      if (isPlainObject(value)) {
        const keys = Object.keys(value).sort(compareCodePoint);
        const treeObj = /* @__PURE__ */ Object.create(null);
        const serParts = [];
        for (const k of keys) {
          const keyCheck = checkScalarBytes(k, maxScalarBytes);
          if (!keyCheck.ok) {
            return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: keyCheck.message };
          }
          const child = visit(value[k], depth + 1);
          if (!child.ok) return child;
          treeObj[k] = child.tree;
          serParts.push(`${JSON.stringify(k)}:${child.serialized}`);
        }
        return { ok: true, tree: treeObj, serialized: `{${serParts.join(",")}}` };
      }
      return { ok: false, code: "INVALID_TREE", reason: "Unsupported object type in nested tree" };
    } finally {
      ancestors.delete(value);
    }
  }
  __name(visit, "visit");
  return visit(obj, 0);
}
__name(canonicalizeNestedTree, "canonicalizeNestedTree");
function normalizeGlobPath(input, convertBackslashes) {
  const normalized = convertBackslashes ? input.replaceAll("\\", "/") : input;
  const parts = [];
  for (const seg of normalized.split("/")) {
    if (seg === "" || seg === ".") continue;
    parts.push(seg);
  }
  return parts;
}
__name(normalizeGlobPath, "normalizeGlobPath");
function matchChunkAtBudgeted(text, chunk, offset, budget) {
  for (let i = 0; i < chunk.length; i += 1) {
    budget.remaining -= 1;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return false;
    }
    const ch = chunk.charCodeAt(i);
    if (ch !== 63 && ch !== text.charCodeAt(offset + i)) return false;
  }
  return true;
}
__name(matchChunkAtBudgeted, "matchChunkAtBudgeted");
function buildKmpTable(pattern) {
  const lps = new Int32Array(pattern.length);
  let len = 0;
  for (let i = 1; i < pattern.length; i += 1) {
    while (len > 0 && pattern.charCodeAt(i) !== pattern.charCodeAt(len)) {
      len = lps[len - 1];
    }
    if (pattern.charCodeAt(i) === pattern.charCodeAt(len)) {
      len += 1;
      lps[i] = len;
    }
  }
  return lps;
}
__name(buildKmpTable, "buildKmpTable");
function advanceKmp(cursor, text, minStart, maxStart, budget) {
  if (minStart > maxStart || budget.exceeded) return -1;
  if (cursor.lastMatch >= minStart) {
    return cursor.lastMatch <= maxStart ? cursor.lastMatch : -1;
  }
  if (cursor.textIdx < minStart) {
    cursor.textIdx = minStart;
    cursor.matched = 0;
  } else {
    while (cursor.matched > 0 && cursor.textIdx - cursor.matched < minStart) {
      cursor.matched = cursor.lps[cursor.matched - 1];
    }
  }
  const pat = cursor.pattern;
  const lps = cursor.lps;
  while (cursor.textIdx < text.length) {
    if (cursor.textIdx - cursor.matched > maxStart) return -1;
    budget.remaining -= 1;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    const ch = text.charCodeAt(cursor.textIdx);
    while (cursor.matched > 0 && ch !== pat.charCodeAt(cursor.matched)) {
      cursor.matched = lps[cursor.matched - 1];
    }
    if (ch === pat.charCodeAt(cursor.matched)) {
      cursor.matched += 1;
      if (cursor.matched === pat.length) {
        const matchStart = cursor.textIdx + 1 - pat.length;
        cursor.textIdx += 1;
        cursor.matched = lps[cursor.matched - 1];
        if (matchStart >= minStart) {
          cursor.lastMatch = matchStart;
          return matchStart <= maxStart ? matchStart : -1;
        }
        continue;
      }
    }
    cursor.textIdx += 1;
  }
  return -1;
}
__name(advanceKmp, "advanceKmp");
function extractLiteralRuns(chunk, buildTables) {
  const runs = [];
  let i = 0;
  while (i < chunk.length) {
    if (chunk.charCodeAt(i) === 63) {
      i += 1;
      continue;
    }
    const start = i;
    while (i < chunk.length && chunk.charCodeAt(i) !== 63) {
      i += 1;
    }
    const str = chunk.slice(start, i);
    runs.push({ offset: start, str, lps: buildTables ? buildKmpTable(str) : null });
  }
  return runs;
}
__name(extractLiteralRuns, "extractLiteralRuns");
function compileChunk(raw) {
  if (!raw.includes("?")) {
    return { raw, hasQmark: false, runs: [] };
  }
  const preliminary = extractLiteralRuns(raw, false);
  if (preliminary.length >= 2 && preliminary.length <= 16) {
    const withTables = preliminary.map((r) => ({
      offset: r.offset,
      str: r.str,
      lps: buildKmpTable(r.str)
    }));
    return { raw, hasQmark: true, runs: withTables };
  }
  return { raw, hasQmark: true, runs: preliminary };
}
__name(compileChunk, "compileChunk");
function compileSegment(pattern) {
  if (!pattern.includes("*")) {
    return pattern.includes("?") ? { kind: "exact_qmark", pattern, minLen: pattern.length } : { kind: "exact_literal", pattern, minLen: pattern.length };
  }
  const chunks = [];
  let start = 0;
  for (let i = 0; i <= pattern.length; i += 1) {
    if (i === pattern.length || pattern.charCodeAt(i) === 42) {
      if (i > start || chunks.length === 0) {
        chunks.push(pattern.slice(start, i));
      } else if (i === pattern.length && pattern.charCodeAt(i - 1) === 42) {
        chunks.push("");
      }
      start = i + 1;
    }
  }
  const prefix = chunks[0];
  const suffix = chunks[chunks.length - 1];
  const middleChunks = [];
  let minLen = prefix.length + suffix.length;
  for (let i = 1; i < chunks.length - 1; i += 1) {
    const chunk = chunks[i];
    if (chunk.length === 0) continue;
    middleChunks.push(compileChunk(chunk));
    minLen += chunk.length;
  }
  return { kind: "wildcard", pattern, prefix, suffix, middleChunks, minLen };
}
__name(compileSegment, "compileSegment");
function findCompiledChunk(text, compiled, start, maxStart, budget) {
  if (start > maxStart || budget.exceeded) return -1;
  if (!compiled.hasQmark) {
    const idx = text.indexOf(compiled.raw, start);
    const cost = idx === -1 ? Math.max(1, text.length - start) : Math.max(1, idx - start + compiled.raw.length);
    budget.remaining -= cost;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    return idx === -1 || idx > maxStart ? -1 : idx;
  }
  const runs = compiled.runs;
  if (runs.length === 0) return start;
  if (runs.length === 1) {
    const only = runs[0];
    const searchFrom = start + only.offset;
    const found = text.indexOf(only.str, searchFrom);
    const cost = found === -1 ? Math.max(1, text.length - searchFrom) : Math.max(1, found - searchFrom + only.str.length);
    budget.remaining -= cost;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    if (found === -1) return -1;
    const pos2 = found - only.offset;
    return pos2 > maxStart ? -1 : pos2;
  }
  if (runs.length <= 16) {
    let candidate = start;
    const cursors = runs.map((run) => ({
      pattern: run.str,
      lps: run.lps,
      textIdx: start + run.offset,
      matched: 0,
      lastMatch: -1
    }));
    while (candidate <= maxStart) {
      let allMatch = true;
      for (let i = 0; i < cursors.length; i += 1) {
        const run = runs[i];
        const cursor = cursors[i];
        const matchStart = advanceKmp(
          cursor,
          text,
          candidate + run.offset,
          maxStart + run.offset,
          budget
        );
        if (matchStart === -1) return -1;
        const aligned = matchStart - run.offset;
        if (aligned > candidate) {
          candidate = aligned;
          allMatch = false;
          break;
        }
      }
      if (allMatch) return candidate;
    }
    return -1;
  }
  let pivotIdx = runs.length - 1;
  let pos = start;
  while (pos <= maxStart) {
    budget.remaining -= 1;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    const pivot = runs[pivotIdx];
    const searchFrom = pos + pivot.offset;
    const found = text.indexOf(pivot.str, searchFrom);
    if (found === -1) {
      budget.remaining -= Math.max(1, text.length - searchFrom);
      if (budget.remaining < 0) budget.exceeded = true;
      return -1;
    }
    budget.remaining -= Math.max(1, found - searchFrom + pivot.str.length);
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    pos = found - pivot.offset;
    if (pos > maxStart) return -1;
    let failedIdx = -1;
    for (let j = 0; j < runs.length; j += 1) {
      if (j === pivotIdx) continue;
      const run = runs[j];
      const runStart = pos + run.offset;
      const runStr = run.str;
      if (text.charCodeAt(runStart) !== runStr.charCodeAt(0) || text.charCodeAt(runStart + runStr.length - 1) !== runStr.charCodeAt(runStr.length - 1)) {
        failedIdx = j;
        break;
      }
      budget.remaining -= runStr.length;
      if (budget.remaining < 0) {
        budget.exceeded = true;
        return -1;
      }
      if (!text.startsWith(runStr, runStart)) {
        failedIdx = j;
        break;
      }
    }
    if (failedIdx === -1) return pos;
    pivotIdx = failedIdx;
    pos += 1;
  }
  return -1;
}
__name(findCompiledChunk, "findCompiledChunk");
function matchCompiledSegment(text, seg, budget) {
  if (budget.exceeded) return false;
  if (seg.kind === "exact_literal") {
    if (text.length !== seg.minLen) {
      budget.remaining -= 1;
      if (budget.remaining < 0) budget.exceeded = true;
      return false;
    }
    budget.remaining -= Math.max(1, seg.minLen);
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return false;
    }
    return text === seg.pattern;
  }
  if (seg.kind === "exact_qmark") {
    if (text.length !== seg.minLen) {
      budget.remaining -= 1;
      if (budget.remaining < 0) budget.exceeded = true;
      return false;
    }
    return matchChunkAtBudgeted(text, seg.pattern, 0, budget);
  }
  if (text.length < seg.minLen) {
    budget.remaining -= 1;
    if (budget.remaining < 0) budget.exceeded = true;
    return false;
  }
  if (!matchChunkAtBudgeted(text, seg.prefix, 0, budget)) return false;
  const endLimit = text.length - seg.suffix.length;
  if (!matchChunkAtBudgeted(text, seg.suffix, endLimit, budget)) return false;
  let pos = seg.prefix.length;
  for (let i = 0; i < seg.middleChunks.length; i += 1) {
    const chunk = seg.middleChunks[i];
    const found = findCompiledChunk(text, chunk, pos, endLimit - chunk.raw.length, budget);
    if (found === -1) return false;
    pos = found + chunk.raw.length;
  }
  return true;
}
__name(matchCompiledSegment, "matchCompiledSegment");
function matchBlockAt(fileSegs, block, start, budget) {
  for (let i = 0; i < block.length; i += 1) {
    if (!matchCompiledSegment(fileSegs[start + i], block[i], budget)) return false;
  }
  return true;
}
__name(matchBlockAt, "matchBlockAt");
function buildSegmentKmpTable(block) {
  const lps = new Int32Array(block.length);
  let len = 0;
  for (let i = 1; i < block.length; i += 1) {
    const cur = block[i].pattern;
    while (len > 0 && cur !== block[len].pattern) {
      len = lps[len - 1];
    }
    if (cur === block[len].pattern) {
      len += 1;
      lps[i] = len;
    }
  }
  return lps;
}
__name(buildSegmentKmpTable, "buildSegmentKmpTable");
function findBlock(fileSegs, block, start, maxStart, budget) {
  if (start > maxStart || budget.exceeded) return -1;
  let allLiteral = true;
  let anchorIdx = -1;
  let anchorLen = -1;
  for (let i = 0; i < block.length; i += 1) {
    const seg = block[i];
    if (seg.kind === "exact_literal") {
      if (seg.minLen >= anchorLen) {
        anchorLen = seg.minLen;
        anchorIdx = i;
      }
    } else {
      allLiteral = false;
    }
  }
  if (allLiteral) {
    const lps = buildSegmentKmpTable(block);
    const maxEndExclusive = maxStart + block.length;
    let matched = 0;
    for (let i = start; i < maxEndExclusive; i += 1) {
      budget.remaining -= 1;
      if (budget.remaining < 0) {
        budget.exceeded = true;
        return -1;
      }
      const fSeg = fileSegs[i];
      while (matched > 0 && fSeg !== block[matched].pattern) {
        matched = lps[matched - 1];
      }
      if (fSeg === block[matched].pattern) {
        matched += 1;
        if (matched === block.length) {
          return i + 1 - block.length;
        }
      }
    }
    return -1;
  }
  if (anchorIdx !== -1) {
    const anchorPat = block[anchorIdx].pattern;
    const anchorMax = maxStart + anchorIdx;
    for (let i = start + anchorIdx; i <= anchorMax; i += 1) {
      budget.remaining -= 1;
      if (budget.remaining < 0) {
        budget.exceeded = true;
        return -1;
      }
      if (fileSegs[i] !== anchorPat) continue;
      const candidate = i - anchorIdx;
      let ok = true;
      for (let j = 0; j < block.length; j += 1) {
        if (j === anchorIdx) continue;
        if (!matchCompiledSegment(fileSegs[candidate + j], block[j], budget)) {
          ok = false;
          break;
        }
      }
      if (ok) return candidate;
      if (budget.exceeded) return -1;
    }
    return -1;
  }
  for (let candidate = start; candidate <= maxStart; candidate += 1) {
    if (matchBlockAt(fileSegs, block, candidate, budget)) return candidate;
    if (budget.exceeded) return -1;
  }
  return -1;
}
__name(findBlock, "findBlock");
function matchPosixGlob(filePath, glob) {
  if (filePath.length === 0 || glob.length === 0 || filePath.includes("\0") || glob.includes("\0") || !checkScalarBytes(filePath, MAX_SCALAR_BYTES).ok || !checkScalarBytes(glob, MAX_SCALAR_BYTES).ok) {
    return false;
  }
  const fileSegs = normalizeGlobPath(filePath, true);
  const rawGlobSegs = normalizeGlobPath(glob, false);
  if (fileSegs.length === 0 || rawGlobSegs.length === 0) return false;
  const blocks = [];
  let currentBlock = [];
  let minTotalSegs = 0;
  let lastWasGlobstar = false;
  for (const seg of rawGlobSegs) {
    if (seg === "**") {
      if (!lastWasGlobstar) {
        blocks.push(currentBlock);
        currentBlock = [];
        lastWasGlobstar = true;
      }
    } else {
      currentBlock.push(compileSegment(seg));
      minTotalSegs += 1;
      lastWasGlobstar = false;
    }
  }
  blocks.push(currentBlock);
  if (fileSegs.length < minTotalSegs) return false;
  const budget = { remaining: MAX_GLOB_WORK, exceeded: false };
  if (blocks.length === 1) {
    const onlyBlock = blocks[0];
    if (fileSegs.length !== onlyBlock.length) return false;
    return matchBlockAt(fileSegs, onlyBlock, 0, budget);
  }
  const prefixBlock = blocks[0];
  const suffixBlock = blocks[blocks.length - 1];
  if (!matchBlockAt(fileSegs, prefixBlock, 0, budget)) return false;
  const endLimit = fileSegs.length - suffixBlock.length;
  if (!matchBlockAt(fileSegs, suffixBlock, endLimit, budget)) return false;
  const middleCount = blocks.length - 2;
  if (middleCount === 0) return true;
  const remainingAfter = new Int32Array(middleCount);
  let acc = 0;
  for (let i = middleCount - 1; i >= 0; i -= 1) {
    remainingAfter[i] = acc;
    acc += blocks[i + 1].length;
  }
  let pos = prefixBlock.length;
  for (let i = 0; i < middleCount; i += 1) {
    const block = blocks[i + 1];
    if (block.length === 0) continue;
    const maxStart = endLimit - remainingAfter[i] - block.length;
    const found = findBlock(fileSegs, block, pos, maxStart, budget);
    if (found === -1) return false;
    pos = found + block.length;
  }
  return true;
}
__name(matchPosixGlob, "matchPosixGlob");

// src/adapters/git.ts
var SAFE_ENV_KEYS = [
  "PATH",
  "HOME",
  "USERPROFILE",
  "SystemRoot",
  "COMSPEC",
  "PATHEXT",
  "TEMP",
  "TMP"
];
var GLOBAL_GIT_HARDENING_ARGS = [
  "--no-lazy-fetch",
  "--no-replace-objects",
  "-c",
  "core.fsmonitor=false"
];
var MIN_GIT_MAJOR = 2;
var MIN_GIT_MINOR = 45;
var GIT_VERSION_RE = /^git version (\d+)\.(\d+)(?:\.(\d+))?(?:[^0-9A-Za-z]|$)/;
var UNSUPPORTED_GIT_VERSION_MESSAGE = "Git 2.45.0 or newer is required for offline acquisition hardening";
var VERIFIED_GIT_VERSIONS = /* @__PURE__ */ new Map();
var METADATA_MAX_BUFFER = 1024 * 1024;
var DIFF_MAX_BUFFER = 16 * 1024 * 1024;
var BLOB_MAX_BUFFER_SLACK = 64;
var MAX_REF_LENGTH = 4096;
var SHALLOW_CHECKOUT_MESSAGE = "Set fetch-depth: 2 (or 0) on actions/checkout";
var HEX_COMMIT_SHA_RE = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
var ACTION_HEX_SHA40_RE = /^[0-9a-f]{40}$/;
var OCTAL_MODE_RE = /^[0-7]{6}$/;
var ZERO_OID_RE = /^0+$/;
var NON_NEGATIVE_INT_RE = /^(?:0|[1-9][0-9]*)$/;
var ASCII_NODE_MODULES_RE = /^node_modules$/i;
var ALLOWED_FILE_MODES = /* @__PURE__ */ new Set(["000000", "100644", "100755"]);
var ALLOWED_DIFF_STATUSES = /* @__PURE__ */ new Set(["A", "D", "M", "T"]);
function foldCaseForCollision(value) {
  return value.normalize("NFC").toUpperCase().toLowerCase().toUpperCase().normalize("NFC");
}
__name(foldCaseForCollision, "foldCaseForCollision");
var TARGET_SPECS = /* @__PURE__ */ new Map([
  ["PACKAGE-LOCK.JSON", { canonicalBasename: "package-lock.json", role: "lockfile", format: "npm-v3" }],
  ["PNPM-LOCK.YAML", { canonicalBasename: "pnpm-lock.yaml", role: "lockfile", format: "pnpm-v9" }],
  ["PNPM-WORKSPACE.YAML", { canonicalBasename: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace" }],
  ["PACKAGE.JSON", { canonicalBasename: "package.json", role: "policy", format: "package-json" }],
  [".NPMRC", { canonicalBasename: ".npmrc", role: "policy", format: "npmrc" }]
]);
var FATAL_UTF8_DECODER2 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function makeErrorDiagnostic(code, message, file = null) {
  return { level: "error", code, file, entryKey: null, message };
}
__name(makeErrorDiagnostic, "makeErrorDiagnostic");
function failedRef(code, message, baseCommit = null, headCommit = null) {
  return {
    ok: false,
    baseCommit,
    headCommit,
    diagnostics: [makeErrorDiagnostic(code, message)]
  };
}
__name(failedRef, "failedRef");
function decodeFatalUtf8(buffer) {
  try {
    return FATAL_UTF8_DECODER2.decode(buffer);
  } catch {
    return null;
  }
}
__name(decodeFatalUtf8, "decodeFatalUtf8");
function decodeSingleLine(buffer) {
  const decoded = decodeFatalUtf8(buffer);
  if (decoded === null) return null;
  const trimmed = decoded.endsWith("\r\n") ? decoded.slice(0, -2) : decoded.endsWith("\n") ? decoded.slice(0, -1) : decoded;
  if (trimmed.includes("\n") || trimmed.includes("\r")) return null;
  return trimmed;
}
__name(decodeSingleLine, "decodeSingleLine");
function buildSafeGitEnv(parentEnv = process.env) {
  const env = {};
  const lowerFallback = /* @__PURE__ */ new Map();
  for (const [key, value] of Object.entries(parentEnv)) {
    if (value === void 0) continue;
    const lower = key.toLowerCase();
    if (!lowerFallback.has(lower)) {
      lowerFallback.set(lower, value);
    }
  }
  for (const canonicalKey of SAFE_ENV_KEYS) {
    if (Object.hasOwn(parentEnv, canonicalKey) && parentEnv[canonicalKey] !== void 0) {
      env[canonicalKey] = parentEnv[canonicalKey];
    } else {
      const fallback = lowerFallback.get(canonicalKey.toLowerCase());
      if (fallback !== void 0) {
        env[canonicalKey] = fallback;
      }
    }
  }
  env["LC_ALL"] = "C";
  env["GIT_CONFIG_NOSYSTEM"] = "1";
  env["GIT_TERMINAL_PROMPT"] = "0";
  return env;
}
__name(buildSafeGitEnv, "buildSafeGitEnv");
function isValidTimeoutMs(timeoutMs) {
  return Number.isSafeInteger(timeoutMs) && timeoutMs >= 1 && timeoutMs <= MAX_GIT_TIMEOUT_MS;
}
__name(isValidTimeoutMs, "isValidTimeoutMs");
function tryRealpath(targetPath) {
  try {
    return realpathSync.native(targetPath);
  } catch {
    return null;
  }
}
__name(tryRealpath, "tryRealpath");
function normalizeWinPathForBoundary(targetPath) {
  const resolved = path.win32.resolve(targetPath);
  let normalized = resolved;
  if (/^\\\\\?\\UNC\\/i.test(resolved)) {
    normalized = `\\\\${resolved.slice(8)}`;
  } else if (/^\\\\\?\\[A-Za-z]:\\/.test(resolved)) {
    normalized = resolved.slice(4);
  }
  return normalized.toUpperCase();
}
__name(normalizeWinPathForBoundary, "normalizeWinPathForBoundary");
function parseGitVersion(versionOutput) {
  const match = GIT_VERSION_RE.exec(versionOutput.trim());
  if (match === null) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = match[3] === void 0 ? 0 : Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  return { major, minor, patch };
}
__name(parseGitVersion, "parseGitVersion");
function isSupportedGitVersion(versionOutput) {
  const parsed = parseGitVersion(versionOutput);
  if (parsed === null) return false;
  return parsed.major > MIN_GIT_MAJOR || parsed.major === MIN_GIT_MAJOR && parsed.minor >= MIN_GIT_MINOR;
}
__name(isSupportedGitVersion, "isSupportedGitVersion");
function isPathInsideBoundary(candidate, boundary, platform = process.platform) {
  const isWin = platform === "win32";
  const pathImpl = isWin ? path.win32 : path.posix;
  const normCand = isWin ? normalizeWinPathForBoundary(candidate) : pathImpl.resolve(candidate);
  const normBound = isWin ? normalizeWinPathForBoundary(boundary) : pathImpl.resolve(boundary);
  const rel = pathImpl.relative(normBound, normCand);
  return rel === "" || rel !== ".." && !rel.startsWith(`..${pathImpl.sep}`) && !pathImpl.isAbsolute(rel);
}
__name(isPathInsideBoundary, "isPathInsideBoundary");
function isInsideAnyBoundary(candidate, boundaries, platform) {
  return boundaries.some((boundary) => isPathInsideBoundary(candidate, boundary, platform));
}
__name(isInsideAnyBoundary, "isInsideAnyBoundary");
function hasGitBoundaryMarker(dir, pathImpl) {
  try {
    lstatSync(pathImpl.join(dir, ".git"));
    return true;
  } catch {
  }
  try {
    return statSync(pathImpl.join(dir, "HEAD")).isFile() && statSync(pathImpl.join(dir, "objects")).isDirectory() && statSync(pathImpl.join(dir, "refs")).isDirectory();
  } catch {
    return false;
  }
}
__name(hasGitBoundaryMarker, "hasGitBoundaryMarker");
function findCheckoutBoundaries(cwd, platform) {
  try {
    if (!statSync(cwd).isDirectory()) return null;
  } catch {
    return null;
  }
  const isWin = platform === "win32";
  const pathImpl = isWin ? path.win32 : path.posix;
  const cwdReal = tryRealpath(cwd);
  if (cwdReal === null) {
    return null;
  }
  const startDirs = [pathImpl.resolve(cwd)];
  if (!startDirs.includes(cwdReal)) {
    startDirs.push(cwdReal);
  }
  const boundaries = /* @__PURE__ */ new Set();
  let foundRepoRoot = false;
  for (const startDir of startDirs) {
    let cur = startDir;
    while (true) {
      if (hasGitBoundaryMarker(cur, pathImpl)) {
        const curReal = tryRealpath(cur);
        if (curReal === null) {
          return null;
        }
        foundRepoRoot = true;
        boundaries.add(cur);
        boundaries.add(curReal);
      }
      const parent = pathImpl.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }
  if (!foundRepoRoot) {
    return null;
  }
  for (const startDir of startDirs) {
    boundaries.add(startDir);
  }
  return [...boundaries];
}
__name(findCheckoutBoundaries, "findCheckoutBoundaries");
function resolveTrustedGitExecutable(safeEnv, cwd, platform = process.platform) {
  const pathVar = safeEnv["PATH"];
  if (pathVar === void 0 || pathVar.length === 0) return null;
  const boundaries = findCheckoutBoundaries(cwd, platform);
  if (boundaries === null) return null;
  const isWin = platform === "win32";
  const pathImpl = isWin ? path.win32 : path.posix;
  const listSep = isWin ? ";" : ":";
  const candidates = isWin ? ["git.exe", "git.com"] : ["git"];
  for (const rawEntry of pathVar.split(listSep)) {
    let entry = rawEntry;
    if (isWin && entry.length >= 2 && entry.startsWith('"') && entry.endsWith('"')) {
      entry = entry.slice(1, -1);
    }
    if (entry.length === 0 || !pathImpl.isAbsolute(entry)) {
      continue;
    }
    const dirAbs = pathImpl.resolve(entry);
    if (isInsideAnyBoundary(dirAbs, boundaries, platform)) {
      continue;
    }
    const dirReal = tryRealpath(dirAbs);
    if (dirReal === null || isInsideAnyBoundary(dirReal, boundaries, platform)) {
      continue;
    }
    for (const candidateName of candidates) {
      const fullPath = pathImpl.join(dirAbs, candidateName);
      try {
        if (!statSync(fullPath).isFile()) continue;
        if (!isWin) {
          accessSync(fullPath, fsConstants.X_OK);
        }
      } catch {
        continue;
      }
      const realExe = tryRealpath(fullPath);
      if (realExe === null || isInsideAnyBoundary(realExe, boundaries, platform)) {
        continue;
      }
      return realExe;
    }
  }
  return null;
}
__name(resolveTrustedGitExecutable, "resolveTrustedGitExecutable");
async function ensureSupportedGitVersion(gitExecutable, cwd, timeoutMs, parentEnv, probe = execFileSafe) {
  let cacheKey = null;
  try {
    const st = statSync(gitExecutable);
    cacheKey = `${gitExecutable}\0${st.mtimeMs}:${st.size}`;
    const cached = VERIFIED_GIT_VERSIONS.get(cacheKey);
    if (cached === true) return null;
    if (cached === false) {
      return {
        ok: false,
        code: "GIT_UNSUPPORTED_VERSION",
        message: UNSUPPORTED_GIT_VERSION_MESSAGE
      };
    }
  } catch {
    return {
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Unable to inspect trusted git executable"
    };
  }
  const versionRes = await probe(
    gitExecutable,
    ["--version"],
    cwd,
    METADATA_MAX_BUFFER,
    timeoutMs,
    parentEnv
  );
  if (!versionRes.ok) {
    return versionRes;
  }
  const line = decodeSingleLine(versionRes.stdout);
  const supported = line !== null && isSupportedGitVersion(line);
  VERIFIED_GIT_VERSIONS.set(cacheKey, supported);
  if (!supported) {
    return {
      ok: false,
      code: "GIT_UNSUPPORTED_VERSION",
      message: UNSUPPORTED_GIT_VERSION_MESSAGE
    };
  }
  return null;
}
__name(ensureSupportedGitVersion, "ensureSupportedGitVersion");
function execFileSafe(executable, args, cwd, maxBuffer, timeoutMs, parentEnv) {
  if (!isValidTimeoutMs(timeoutMs)) {
    return Promise.resolve({
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Invalid git command timeout"
    });
  }
  if (!Number.isSafeInteger(maxBuffer) || maxBuffer < 1) {
    return Promise.resolve({
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Invalid git output buffer limit"
    });
  }
  const env = buildSafeGitEnv(parentEnv);
  return new Promise((resolve) => {
    execFile(
      executable,
      [...args],
      {
        cwd,
        env,
        windowsHide: true,
        encoding: "buffer",
        maxBuffer,
        timeout: timeoutMs
      },
      (error, stdout) => {
        if (error !== null) {
          const errObj = error;
          if (errObj.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
            resolve({
              ok: false,
              code: "GIT_OUTPUT_TOO_LARGE",
              message: "Git command output exceeded maximum buffer size"
            });
            return;
          }
          if (errObj.code === "ETIMEDOUT" || errObj.killed === true) {
            resolve({
              ok: false,
              code: "GIT_TIMEOUT",
              message: "Git command timed out"
            });
            return;
          }
          resolve({
            ok: false,
            code: "GIT_COMMAND_FAILED",
            message: "Git command failed"
          });
          return;
        }
        resolve({
          ok: true,
          stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout)
        });
      }
    );
  });
}
__name(execFileSafe, "execFileSafe");
async function runGitCommand(args, cwd, maxBuffer, options) {
  const timeoutMs = options?.timeoutMs ?? MAX_GIT_TIMEOUT_MS;
  if (!isValidTimeoutMs(timeoutMs)) {
    return {
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Invalid git command timeout"
    };
  }
  const finalArgs = [...GLOBAL_GIT_HARDENING_ARGS, ...args];
  if (options?.commandRunner !== void 0) {
    return options.commandRunner(finalArgs, cwd, maxBuffer, timeoutMs);
  }
  const safeEnv = buildSafeGitEnv(options?.parentEnv);
  const gitExecutable = resolveTrustedGitExecutable(safeEnv, cwd);
  if (gitExecutable === null) {
    return {
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Unable to locate a trusted git executable"
    };
  }
  const versionFailure = await ensureSupportedGitVersion(
    gitExecutable,
    cwd,
    timeoutMs,
    options?.parentEnv
  );
  if (versionFailure !== null) {
    return versionFailure;
  }
  return execFileSafe(gitExecutable, finalArgs, cwd, maxBuffer, timeoutMs, options?.parentEnv);
}
__name(runGitCommand, "runGitCommand");
function validateGitRef(ref) {
  if (ref.length === 0 || ref.length > MAX_REF_LENGTH || ref.startsWith("-") || ref !== ref.trim() || ref.includes("..") || ref.includes(":") || ref.includes("\\")) {
    return false;
  }
  for (let i = 0; i < ref.length; i += 1) {
    const code = ref.charCodeAt(i);
    if (code <= 32 || code === 127) return false;
  }
  return true;
}
__name(validateGitRef, "validateGitRef");
function isHexCommitSha(value) {
  return HEX_COMMIT_SHA_RE.test(value);
}
__name(isHexCommitSha, "isHexCommitSha");
function isNonZeroHexCommitSha(value) {
  return HEX_COMMIT_SHA_RE.test(value) && !ZERO_OID_RE.test(value);
}
__name(isNonZeroHexCommitSha, "isNonZeroHexCommitSha");
function isActionHexSha40(value) {
  return ACTION_HEX_SHA40_RE.test(value) && !ZERO_OID_RE.test(value);
}
__name(isActionHexSha40, "isActionHexSha40");
async function revParseCommit(ref, cwd, options) {
  if (!validateGitRef(ref)) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  const res = await runGitCommand(
    ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`],
    cwd,
    METADATA_MAX_BUFFER,
    options
  );
  if (!res.ok) {
    return {
      ok: false,
      errorCode: res.code === "GIT_TIMEOUT" || res.code === "GIT_UNSUPPORTED_VERSION" ? res.code : "GIT_COMMAND_FAILED"
    };
  }
  const sha = decodeSingleLine(res.stdout);
  if (sha === null || !isNonZeroHexCommitSha(sha)) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  return { ok: true, sha };
}
__name(revParseCommit, "revParseCommit");
async function runMergeBase(baseCommit, headCommit, cwd, options) {
  if (!isNonZeroHexCommitSha(baseCommit) || !isNonZeroHexCommitSha(headCommit) || baseCommit.length !== headCommit.length) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  const res = await runGitCommand(
    ["merge-base", baseCommit, headCommit],
    cwd,
    METADATA_MAX_BUFFER,
    options
  );
  if (!res.ok) {
    return {
      ok: false,
      errorCode: res.code === "GIT_TIMEOUT" || res.code === "GIT_UNSUPPORTED_VERSION" ? res.code : "GIT_COMMAND_FAILED"
    };
  }
  const sha = decodeSingleLine(res.stdout);
  if (sha === null || !isNonZeroHexCommitSha(sha) || sha.length !== baseCommit.length) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  return { ok: true, sha };
}
__name(runMergeBase, "runMergeBase");
async function checkNotShallow(cwd, options, shallowMessage, baseCommit = null, headCommit = null) {
  const shallowRes = await runGitCommand(
    ["rev-parse", "--is-shallow-repository"],
    cwd,
    METADATA_MAX_BUFFER,
    options
  );
  if (!shallowRes.ok) {
    if (shallowRes.code === "GIT_TIMEOUT") {
      return failedRef(
        "GIT_TIMEOUT",
        "Git command timed out while checking repository depth",
        baseCommit,
        headCommit
      );
    }
    if (shallowRes.code === "GIT_UNSUPPORTED_VERSION") {
      return failedRef(
        "GIT_UNSUPPORTED_VERSION",
        UNSUPPORTED_GIT_VERSION_MESSAGE,
        baseCommit,
        headCommit
      );
    }
    return failedRef(
      "GIT_COMMAND_FAILED",
      "Unable to verify repository shallow status",
      baseCommit,
      headCommit
    );
  }
  const shallowFlag = decodeSingleLine(shallowRes.stdout);
  if (shallowFlag === "true") {
    return failedRef("GIT_SHALLOW_CHECKOUT", shallowMessage, baseCommit, headCommit);
  }
  if (shallowFlag !== "false") {
    return failedRef(
      "GIT_COMMAND_FAILED",
      "Git returned malformed shallow-repository status",
      baseCommit,
      headCommit
    );
  }
  return null;
}
__name(checkNotShallow, "checkNotShallow");
function mapGitError(errorCode, timeoutMessage, fallbackCode, fallbackMessage, baseCommit = null, headCommit = null) {
  if (errorCode === "GIT_TIMEOUT") {
    return failedRef("GIT_TIMEOUT", timeoutMessage, baseCommit, headCommit);
  }
  if (errorCode === "GIT_UNSUPPORTED_VERSION") {
    return failedRef(
      "GIT_UNSUPPORTED_VERSION",
      UNSUPPORTED_GIT_VERSION_MESSAGE,
      baseCommit,
      headCommit
    );
  }
  return failedRef(fallbackCode, fallbackMessage, baseCommit, headCommit);
}
__name(mapGitError, "mapGitError");
async function resolveActionRefs(input) {
  if (!isActionHexSha40(input.eventBaseSha) || !isActionHexSha40(input.eventHeadSha)) {
    return failedRef("GIT_INVALID_REF", "Invalid pull request commit SHA");
  }
  const revList = await runGitCommand(
    ["rev-list", "--parents", "-n", "1", "HEAD", "--"],
    input.cwd,
    METADATA_MAX_BUFFER,
    input
  );
  if (!revList.ok) {
    if (revList.code === "GIT_TIMEOUT") {
      return failedRef("GIT_TIMEOUT", "Git command timed out while inspecting HEAD");
    }
    if (revList.code === "GIT_UNSUPPORTED_VERSION") {
      return failedRef("GIT_UNSUPPORTED_VERSION", UNSUPPORTED_GIT_VERSION_MESSAGE);
    }
    return failedRef("GIT_COMMAND_FAILED", "Unable to inspect HEAD commit");
  }
  const line = decodeSingleLine(revList.stdout);
  const tokens = line === null || line.length === 0 ? [] : line.split(" ");
  if (tokens.length === 0 || !tokens.every(isActionHexSha40)) {
    return failedRef("GIT_COMMAND_FAILED", "Git returned malformed HEAD parent metadata");
  }
  if (tokens.length === 3 && tokens[1] === input.eventBaseSha && tokens[2] === input.eventHeadSha) {
    const parentCheck = await revParseCommit(tokens[1], input.cwd, input);
    if (!parentCheck.ok || parentCheck.sha !== tokens[1]) {
      return mapGitError(
        parentCheck.ok ? "GIT_COMMAND_FAILED" : parentCheck.errorCode,
        "Git command timed out while verifying base commit",
        "GIT_SHALLOW_CHECKOUT",
        SHALLOW_CHECKOUT_MESSAGE
      );
    }
    const eventHeadCheck = await revParseCommit(tokens[2], input.cwd, input);
    if (!eventHeadCheck.ok || eventHeadCheck.sha !== tokens[2]) {
      return mapGitError(
        eventHeadCheck.ok ? "GIT_COMMAND_FAILED" : eventHeadCheck.errorCode,
        "Git command timed out while verifying PR head commit",
        "GIT_SHALLOW_CHECKOUT",
        SHALLOW_CHECKOUT_MESSAGE
      );
    }
    const headCheck = await revParseCommit(tokens[0], input.cwd, input);
    if (!headCheck.ok || headCheck.sha !== tokens[0]) {
      return mapGitError(
        headCheck.ok ? "GIT_COMMAND_FAILED" : headCheck.errorCode,
        "Git command timed out while verifying HEAD commit",
        "GIT_SHALLOW_CHECKOUT",
        SHALLOW_CHECKOUT_MESSAGE
      );
    }
    return {
      ok: true,
      baseCommit: parentCheck.sha,
      headCommit: headCheck.sha,
      diagnostics: []
    };
  }
  const shallowFailure = await checkNotShallow(input.cwd, input, SHALLOW_CHECKOUT_MESSAGE);
  if (shallowFailure !== null) {
    return shallowFailure;
  }
  const baseExists = await revParseCommit(input.eventBaseSha, input.cwd, input);
  if (!baseExists.ok || baseExists.sha !== input.eventBaseSha) {
    return mapGitError(
      baseExists.ok ? "GIT_COMMAND_FAILED" : baseExists.errorCode,
      "Git command timed out while verifying base commit",
      "GIT_SHALLOW_CHECKOUT",
      SHALLOW_CHECKOUT_MESSAGE
    );
  }
  const headExists = await revParseCommit(input.eventHeadSha, input.cwd, input);
  if (!headExists.ok || headExists.sha !== input.eventHeadSha) {
    return mapGitError(
      headExists.ok ? "GIT_COMMAND_FAILED" : headExists.errorCode,
      "Git command timed out while verifying head commit",
      "GIT_SHALLOW_CHECKOUT",
      SHALLOW_CHECKOUT_MESSAGE
    );
  }
  const mergeBase = await runMergeBase(baseExists.sha, headExists.sha, input.cwd, input);
  if (!mergeBase.ok || !isActionHexSha40(mergeBase.sha)) {
    return mapGitError(
      mergeBase.ok ? "GIT_COMMAND_FAILED" : mergeBase.errorCode,
      "Git command timed out while computing merge-base",
      "GIT_SHALLOW_CHECKOUT",
      SHALLOW_CHECKOUT_MESSAGE
    );
  }
  return {
    ok: true,
    baseCommit: mergeBase.sha,
    headCommit: headExists.sha,
    diagnostics: []
  };
}
__name(resolveActionRefs, "resolveActionRefs");
function isValidDiffPath(filePath) {
  if (filePath.length === 0 || filePath.startsWith("/") || filePath.endsWith("/")) {
    return false;
  }
  const segments = filePath.split("/");
  return segments.every((seg) => seg.length > 0 && seg !== "." && seg !== "..");
}
__name(isValidDiffPath, "isValidDiffPath");
function malformedDiffResult(message) {
  return {
    ok: false,
    diagnostic: makeErrorDiagnostic("GIT_MALFORMED_DIFF_RECORD", message)
  };
}
__name(malformedDiffResult, "malformedDiffResult");
function parseRawDiffZ(rawBuffer) {
  if (rawBuffer.byteLength === 0) {
    return { ok: true, records: [] };
  }
  const decoded = decodeFatalUtf8(rawBuffer);
  if (decoded === null) {
    return malformedDiffResult("Git diff output contains invalid UTF-8");
  }
  if (!decoded.endsWith("\0")) {
    return malformedDiffResult("Git diff output is truncated");
  }
  const tokens = decoded.slice(0, -1).split("\0");
  if (tokens.length % 2 !== 0) {
    return malformedDiffResult("Git diff output has an odd number of NUL-delimited fields");
  }
  const records = [];
  const seenPaths = /* @__PURE__ */ new Set();
  let expectedOidLength = null;
  for (let i = 0; i < tokens.length; i += 2) {
    const meta = tokens[i];
    const filePath = tokens[i + 1];
    if (!meta.startsWith(":")) {
      return malformedDiffResult("Git diff metadata record is missing leading colon");
    }
    const fields = meta.slice(1).split(" ");
    if (fields.length !== 5) {
      return malformedDiffResult("Git diff metadata record has unexpected field count");
    }
    const [srcMode, dstMode, srcOid, dstOid, status] = fields;
    if (!OCTAL_MODE_RE.test(srcMode) || !OCTAL_MODE_RE.test(dstMode)) {
      return malformedDiffResult("Git diff record contains invalid file mode");
    }
    if (!isHexCommitSha(srcOid) || !isHexCommitSha(dstOid) || srcOid.length !== dstOid.length) {
      return malformedDiffResult("Git diff record contains invalid object ID");
    }
    if (expectedOidLength === null) {
      expectedOidLength = srcOid.length;
    } else if (srcOid.length !== expectedOidLength) {
      return malformedDiffResult("Git diff stream mixes incompatible object ID lengths");
    }
    if (!ALLOWED_DIFF_STATUSES.has(status)) {
      return malformedDiffResult("Git diff record contains unsupported status code");
    }
    const srcAbsent = srcMode === "000000";
    const dstAbsent = dstMode === "000000";
    if (status === "A" && (!srcAbsent || dstAbsent) || status === "D" && (!dstAbsent || srcAbsent) || (status === "M" || status === "T") && (srcAbsent || dstAbsent)) {
      return malformedDiffResult("Git diff record has inconsistent mode and status");
    }
    if (status === "M" && srcMode.slice(0, 3) !== dstMode.slice(0, 3)) {
      return malformedDiffResult("Git diff record has inconsistent mode transition for status M");
    }
    if (status === "M" && srcMode === dstMode && srcOid === dstOid) {
      return malformedDiffResult("Git diff record with status M has identical mode and object ID");
    }
    if (status === "T" && srcMode.slice(0, 3) === dstMode.slice(0, 3)) {
      return malformedDiffResult("Git diff record has inconsistent mode transition for status T");
    }
    if (srcAbsent !== ZERO_OID_RE.test(srcOid) || dstAbsent !== ZERO_OID_RE.test(dstOid)) {
      return malformedDiffResult("Git diff record has inconsistent mode and object ID");
    }
    if (!isValidDiffPath(filePath)) {
      return malformedDiffResult("Git diff record contains invalid repository path");
    }
    if (seenPaths.has(filePath)) {
      return malformedDiffResult("Git diff output contains duplicate repository paths");
    }
    seenPaths.add(filePath);
    records.push({
      srcMode,
      dstMode,
      srcOid,
      dstOid,
      status,
      path: filePath
    });
  }
  records.sort((a, b) => compareCodePoint(a.path, b.path));
  return { ok: true, records };
}
__name(parseRawDiffZ, "parseRawDiffZ");
async function readGitBlob(oid, filePath, cwd, budget, options) {
  const sizeRes = await runGitCommand(
    ["cat-file", "-s", oid],
    cwd,
    METADATA_MAX_BUFFER,
    options
  );
  if (!sizeRes.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(sizeRes.code, sizeRes.message, filePath)
    };
  }
  const sizeLine = decodeSingleLine(sizeRes.stdout);
  if (sizeLine === null || !NON_NEGATIVE_INT_RE.test(sizeLine)) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "GIT_COMMAND_FAILED",
        "Git returned an invalid blob size",
        filePath
      )
    };
  }
  const expectedSize = Number(sizeLine);
  if (!Number.isSafeInteger(expectedSize) || expectedSize < 0) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "GIT_COMMAND_FAILED",
        "Git returned an unsafe blob size",
        filePath
      )
    };
  }
  const fileSizeCheck = checkFileSize(expectedSize);
  if (!fileSizeCheck.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(fileSizeCheck.code, fileSizeCheck.message, filePath)
    };
  }
  const budgetCheck = budget.consumeBytes(expectedSize);
  if (!budgetCheck.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(budgetCheck.code, budgetCheck.message, filePath),
      budgetExceeded: true
    };
  }
  const blobRes = await runGitCommand(
    ["cat-file", "blob", oid],
    cwd,
    expectedSize + BLOB_MAX_BUFFER_SLACK,
    options
  );
  if (!blobRes.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(blobRes.code, blobRes.message, filePath)
    };
  }
  if (blobRes.stdout.byteLength !== expectedSize) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "GIT_BLOB_SIZE_MISMATCH",
        "Git blob length did not match reported object size",
        filePath
      )
    };
  }
  if (blobRes.stdout.includes(0)) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "BLOB_CONTAINS_NUL",
        "Target file blob contains a NUL byte",
        filePath
      )
    };
  }
  const text = decodeFatalUtf8(blobRes.stdout);
  if (text === null) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "BLOB_INVALID_UTF8",
        "Target file blob is not valid UTF-8",
        filePath
      )
    };
  }
  return { ok: true, text };
}
__name(readGitBlob, "readGitBlob");
function getChangeKind(record) {
  if (record.srcMode === "000000") return "baseline";
  if (record.dstMode === "000000") return "deleted";
  return "diff";
}
__name(getChangeKind, "getChangeKind");
function compareScannedFiles(a, b) {
  return compareCodePoint(a.path, b.path) || compareCodePoint(a.role, b.role) || compareCodePoint(a.changeKind, b.changeKind);
}
__name(compareScannedFiles, "compareScannedFiles");
async function discoverAndReadTargets(input) {
  if (!isNonZeroHexCommitSha(input.baseCommit) || !isNonZeroHexCommitSha(input.headCommit) || input.baseCommit.length !== input.headCommit.length) {
    return {
      targets: [],
      files: [],
      diagnostics: [
        makeErrorDiagnostic("GIT_INVALID_REF", "Invalid commit SHA for git diff")
      ],
      ignoredFileCount: 0,
      uninspectedFileCount: 0
    };
  }
  const diffRes = await runGitCommand(
    [
      "diff",
      "--raw",
      "-z",
      "--no-abbrev",
      "--no-renames",
      "--no-ext-diff",
      "--no-textconv",
      "--no-relative",
      "--ignore-submodules=none",
      input.baseCommit,
      input.headCommit,
      "--"
    ],
    input.cwd,
    DIFF_MAX_BUFFER,
    input
  );
  if (!diffRes.ok) {
    return {
      targets: [],
      files: [],
      diagnostics: [makeErrorDiagnostic(diffRes.code, diffRes.message)],
      ignoredFileCount: 0,
      uninspectedFileCount: 0
    };
  }
  const parsed = parseRawDiffZ(diffRes.stdout);
  if (!parsed.ok) {
    return {
      targets: [],
      files: [],
      diagnostics: [parsed.diagnostic],
      ignoredFileCount: 0,
      uninspectedFileCount: 0
    };
  }
  if (parsed.records.length > 0 && parsed.records[0].srcOid.length !== input.baseCommit.length) {
    return {
      targets: [],
      files: [],
      diagnostics: [
        makeErrorDiagnostic(
          "GIT_MALFORMED_DIFF_RECORD",
          "Git diff record object ID width does not match commit object ID width"
        )
      ],
      ignoredFileCount: 0,
      uninspectedFileCount: 0
    };
  }
  const ignorePaths = input.ignorePaths ?? [];
  const discovered = [];
  const foldedGroupStats = /* @__PURE__ */ new Map();
  for (const record of parsed.records) {
    const slashSegments = record.path.split("/");
    if (slashSegments.some((seg) => ASCII_NODE_MODULES_RE.test(seg))) {
      continue;
    }
    const hasBackslash = record.path.includes("\\");
    let basename = slashSegments[slashSegments.length - 1];
    let spec = TARGET_SPECS.get(foldCaseForCollision(basename));
    if (spec === void 0 && hasBackslash) {
      const winSegments = record.path.split(/[\\/]/);
      const winBasename = winSegments[winSegments.length - 1];
      const winSpec = TARGET_SPECS.get(foldCaseForCollision(winBasename));
      if (winSpec !== void 0) {
        spec = winSpec;
        basename = winBasename;
      }
    }
    if (spec === void 0) {
      continue;
    }
    const isIgnored = hasBackslash ? false : ignorePaths.some((glob) => matchPosixGlob(record.path, glob));
    discovered.push({ record, basename, spec, isIgnored, hasBackslash });
    const foldedPath = foldCaseForCollision(record.path);
    const stats = foldedGroupStats.get(foldedPath);
    if (stats === void 0) {
      foldedGroupStats.set(foldedPath, { count: 1, hasNonIgnored: !isIgnored });
    } else {
      stats.count += 1;
      if (!isIgnored) {
        stats.hasNonIgnored = true;
      }
    }
  }
  const targets = [];
  const files = [];
  const diagnostics = [];
  const budget = new BudgetTracker();
  let ignoredFileCount = 0;
  let lockfilesCapped = false;
  let policyFilesCapped = false;
  let bytesBudgetExceeded = false;
  let lockfileCapFile = null;
  let policyCapFile = null;
  let byteCapFile = null;
  let uninspectedLockfiles = 0;
  let uninspectedPolicies = 0;
  let uninspectedByteBudgetFiles = 0;
  for (const entry of discovered) {
    const { record, basename, spec, isIgnored, hasBackslash } = entry;
    const stats = foldedGroupStats.get(foldCaseForCollision(record.path));
    if (isIgnored && !stats.hasNonIgnored) {
      files.push({
        path: record.path,
        role: spec.role,
        format: spec.format,
        changeKind: "ignored"
      });
      ignoredFileCount += 1;
      continue;
    }
    const changeKind = getChangeKind(record);
    const isUnsafeMode = !ALLOWED_FILE_MODES.has(record.srcMode) || !ALLOWED_FILE_MODES.has(record.dstMode);
    const isNonCanonical = basename !== spec.canonicalBasename;
    const isColliding = stats.count > 1;
    if (hasBackslash) {
      diagnostics.push(
        makeErrorDiagnostic(
          "GIT_UNSAFE_PATH",
          "Target path contains literal backslash character",
          record.path
        )
      );
    }
    if (isUnsafeMode) {
      diagnostics.push(
        makeErrorDiagnostic(
          "GIT_UNSAFE_FILE_MODE",
          `Unsupported git file mode (${record.srcMode} -> ${record.dstMode})`,
          record.path
        )
      );
    }
    if (isNonCanonical || isColliding) {
      diagnostics.push(
        makeErrorDiagnostic(
          "GIT_AMBIGUOUS_PATH_CASING",
          "Target path has non-canonical or colliding casing",
          record.path
        )
      );
    }
    if (hasBackslash || isUnsafeMode || isNonCanonical || isColliding) {
      files.push({
        path: record.path,
        role: spec.role,
        format: "unknown",
        changeKind
      });
      continue;
    }
    if (spec.role === "lockfile") {
      if (lockfilesCapped) {
        uninspectedLockfiles += 1;
        continue;
      }
      const cap = budget.consumeLockfile();
      if (!cap.ok) {
        lockfilesCapped = true;
        lockfileCapFile = record.path;
        uninspectedLockfiles += 1;
        continue;
      }
    } else {
      if (policyFilesCapped) {
        uninspectedPolicies += 1;
        continue;
      }
      const cap = budget.consumePolicyFile();
      if (!cap.ok) {
        policyFilesCapped = true;
        policyCapFile = record.path;
        uninspectedPolicies += 1;
        continue;
      }
    }
    if (spec.role === "lockfile" && record.dstMode === "000000") {
      files.push({
        path: record.path,
        role: "lockfile",
        format: spec.format,
        changeKind: "deleted"
      });
      continue;
    }
    if (bytesBudgetExceeded) {
      uninspectedByteBudgetFiles += 1;
      continue;
    }
    if (spec.role === "policy" && record.dstMode === "000000") {
      const baseBlob2 = await readGitBlob(record.srcOid, record.path, input.cwd, budget, input);
      if (!baseBlob2.ok) {
        if (baseBlob2.budgetExceeded === true) {
          bytesBudgetExceeded = true;
          byteCapFile = record.path;
          uninspectedByteBudgetFiles += 1;
        } else {
          files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
          diagnostics.push(baseBlob2.diagnostic);
        }
        continue;
      }
      files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
      targets.push({
        path: record.path,
        role: "policy",
        format: spec.format,
        changeKind: "deleted",
        baseText: baseBlob2.text,
        headText: null
      });
      continue;
    }
    if (record.srcMode === "000000") {
      const headBlob2 = await readGitBlob(record.dstOid, record.path, input.cwd, budget, input);
      if (!headBlob2.ok) {
        if (headBlob2.budgetExceeded === true) {
          bytesBudgetExceeded = true;
          byteCapFile = record.path;
          uninspectedByteBudgetFiles += 1;
        } else {
          files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
          diagnostics.push(headBlob2.diagnostic);
        }
        continue;
      }
      files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
      targets.push({
        path: record.path,
        role: spec.role,
        format: spec.format,
        changeKind: "baseline",
        baseText: null,
        headText: headBlob2.text
      });
      continue;
    }
    const baseBlob = await readGitBlob(record.srcOid, record.path, input.cwd, budget, input);
    if (!baseBlob.ok) {
      if (baseBlob.budgetExceeded === true) {
        bytesBudgetExceeded = true;
        byteCapFile = record.path;
        uninspectedByteBudgetFiles += 1;
      } else {
        files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
        diagnostics.push(baseBlob.diagnostic);
      }
      continue;
    }
    const headBlob = await readGitBlob(record.dstOid, record.path, input.cwd, budget, input);
    if (!headBlob.ok) {
      if (headBlob.budgetExceeded === true) {
        bytesBudgetExceeded = true;
        byteCapFile = record.path;
        uninspectedByteBudgetFiles += 1;
      } else {
        files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
        diagnostics.push(headBlob.diagnostic);
      }
      continue;
    }
    files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
    targets.push({
      path: record.path,
      role: spec.role,
      format: spec.format,
      changeKind: "diff",
      baseText: baseBlob.text,
      headText: headBlob.text
    });
  }
  if (lockfilesCapped) {
    diagnostics.push(
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate lockfile limit of ${MAX_LOCKFILES} exceeded; ${uninspectedLockfiles} remaining lockfile(s) not inspected`,
        lockfileCapFile
      )
    );
  }
  if (policyFilesCapped) {
    diagnostics.push(
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate policy file limit of ${MAX_POLICY_FILES} exceeded; ${uninspectedPolicies} remaining policy file(s) not inspected`,
        policyCapFile
      )
    );
  }
  if (bytesBudgetExceeded) {
    diagnostics.push(
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate byte budget of ${MAX_TOTAL_BYTES} bytes exceeded; ${uninspectedByteBudgetFiles} remaining target file(s) not inspected`,
        byteCapFile
      )
    );
  }
  files.sort(compareScannedFiles);
  targets.sort((a, b) => compareCodePoint(a.path, b.path));
  return {
    targets,
    files,
    diagnostics,
    ignoredFileCount,
    uninspectedFileCount: uninspectedLockfiles + uninspectedPolicies + uninspectedByteBudgetFiles
  };
}
__name(discoverAndReadTargets, "discoverAndReadTargets");

// src/adapters/parse.ts
var import_yaml = __toESM(require_dist(), 1);
var ALLOWED_CORE_YAML_TAGS = /* @__PURE__ */ new Set([
  "tag:yaml.org,2002:str",
  "tag:yaml.org,2002:int",
  "tag:yaml.org,2002:float",
  "tag:yaml.org,2002:bool",
  "tag:yaml.org,2002:null",
  "tag:yaml.org,2002:map",
  "tag:yaml.org,2002:seq"
]);
var MAX_ALLOWED_CORE_YAML_TAG_LENGTH = 23;
var MAX_ALLOWED_CORE_VERBATIM_TAG_LENGTH = MAX_ALLOWED_CORE_YAML_TAG_LENGTH + 3;
var YAML_ABORT_SENTINEL = /* @__PURE__ */ Symbol("YAML_ABORT_SENTINEL");
var MAX_CONSECUTIVE_TRIVIA = 16384;
var MAX_INITIAL_TRIVIA = 16384;
var MAX_INITIAL_LEXEMES = 32768;
var MAX_SCALAR_LEXEMES = 32768;
var MAX_BLOCK_SCALAR_LINES = 32768;
var MAX_YAML_DIRECTIVES = 64;
var MAX_TOP_LEVEL_CST_TOKENS = 32768;
var MAX_SCALAR_COMPOSITION_OPS = MAX_SCALAR_BYTES;
var MAX_COMBINED_HEAP_BYTES = 50 * 1024 * 1024;
var COMPOSITION_OP_BYTES = 32;
var MIN_DYNAMIC_HEAP_ALLOWANCE_BYTES = 256 * 1024;
var BLOCK_SCALAR_OPS_PER_LINE = 4;
function isYamlUriChar(code) {
  if (code >= 48 && code <= 57 || code >= 65 && code <= 90 || code >= 97 && code <= 122) {
    return true;
  }
  switch (code) {
    case 33:
    // !
    case 35:
    // #
    case 36:
    // $
    case 38:
    // &
    case 39:
    // '
    case 40:
    // (
    case 41:
    // )
    case 42:
    // *
    case 43:
    // +
    case 44:
    // ,
    case 45:
    // -
    case 46:
    // .
    case 47:
    // /
    case 58:
    // :
    case 59:
    // ;
    case 61:
    // =
    case 63:
    // ?
    case 64:
    // @
    case 91:
    // [
    case 93:
    // ]
    case 95:
    // _
    case 126:
      return true;
    default:
      return false;
  }
}
__name(isYamlUriChar, "isYamlUriChar");
function isValidYamlTagHandle(handle) {
  if (handle.length === 0 || handle.charCodeAt(0) !== 33) {
    return false;
  }
  if (handle.length === 1) {
    return true;
  }
  if (handle.length === 2) {
    return handle.charCodeAt(1) === 33;
  }
  if (handle.charCodeAt(handle.length - 1) !== 33) {
    return false;
  }
  for (let i = 1; i < handle.length - 1; i += 1) {
    const c = handle.charCodeAt(i);
    if (!(c >= 48 && c <= 57 || c >= 65 && c <= 90 || c >= 97 && c <= 122 || c === 45)) {
      return false;
    }
  }
  return true;
}
__name(isValidYamlTagHandle, "isValidYamlTagHandle");
function isValidYamlTagPrefix(prefix) {
  const len = prefix.length;
  if (len === 0) {
    return false;
  }
  let i = 0;
  const first = prefix.charCodeAt(0);
  if (first === 33) {
    i = 1;
  } else if (first === 37) {
    if (len < 3 || parseHexDigit(prefix.charCodeAt(1)) < 0 || parseHexDigit(prefix.charCodeAt(2)) < 0) {
      return false;
    }
    i = 3;
  } else if (isYamlUriChar(first) && first !== 44 && first !== 91 && first !== 93) {
    i = 1;
  } else {
    return false;
  }
  while (i < len) {
    const c = prefix.charCodeAt(i);
    if (c === 37) {
      if (i + 2 >= len || parseHexDigit(prefix.charCodeAt(i + 1)) < 0 || parseHexDigit(prefix.charCodeAt(i + 2)) < 0) {
        return false;
      }
      i += 3;
    } else if (isYamlUriChar(c)) {
      i += 1;
    } else {
      return false;
    }
  }
  return true;
}
__name(isValidYamlTagPrefix, "isValidYamlTagPrefix");
function fail(code, file, message) {
  return {
    ok: false,
    diagnostic: {
      level: "error",
      code,
      file,
      entryKey: null,
      message
    }
  };
}
__name(fail, "fail");
function isNonNegativeSafeInt2(value) {
  return Number.isSafeInteger(value) && value >= 0;
}
__name(isNonNegativeSafeInt2, "isNonNegativeSafeInt");
function resolveLimits(options, file) {
  const maxFileBytes = options?.maxFileBytes ?? MAX_FILE_BYTES;
  const maxDepth = options?.maxDepth ?? MAX_DEPTH;
  const maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  const maxScalarBytes = options?.maxScalarBytes ?? MAX_SCALAR_BYTES;
  if (!isNonNegativeSafeInt2(maxFileBytes) || !isNonNegativeSafeInt2(maxEntries) || !isNonNegativeSafeInt2(maxScalarBytes) || !Number.isSafeInteger(maxDepth) || maxDepth < 1) {
    return {
      ok: false,
      result: fail("PARSE_INVALID_OPTIONS", file, "Invalid parser limit options")
    };
  }
  return {
    ok: true,
    limits: { maxFileBytes, maxDepth, maxEntries, maxScalarBytes }
  };
}
__name(resolveLimits, "resolveLimits");
function isAllowedCoreTag(tag) {
  if (tag === void 0) {
    return true;
  }
  return typeof tag === "string" && tag.length <= MAX_ALLOWED_CORE_YAML_TAG_LENGTH && ALLOWED_CORE_YAML_TAGS.has(tag);
}
__name(isAllowedCoreTag, "isAllowedCoreTag");
function isJsonWhitespace(code) {
  return code === 32 || code === 9 || code === 10 || code === 13;
}
__name(isJsonWhitespace, "isJsonWhitespace");
function isAsciiDigit(code) {
  return code >= 48 && code <= 57;
}
__name(isAsciiDigit, "isAsciiDigit");
function parseHexDigit(code) {
  if (code >= 48 && code <= 57) {
    return code - 48;
  }
  if (code >= 65 && code <= 70) {
    return code - 55;
  }
  if (code >= 97 && code <= 102) {
    return code - 87;
  }
  return -1;
}
__name(parseHexDigit, "parseHexDigit");
function isSafeObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === null;
}
__name(isSafeObject, "isSafeObject");
var JSON_ESC_BATCH_LIMIT = 1024;
function scanJsonString(text, startPos, collectKey, maxScalarBytes, remainingHeapBytes, file) {
  const len = text.length;
  let pos = startPos + 1;
  let utf8Bytes = 0;
  let decodedCodeUnits = 0;
  let prevWasHighSurrogate = false;
  let hasEscape = false;
  let runStart = pos;
  const chunks = [];
  let escBatch = null;
  const flushEscBatch = /* @__PURE__ */ __name(() => {
    if (escBatch !== null && escBatch.length > 0) {
      chunks.push(String.fromCharCode(...escBatch));
      escBatch.length = 0;
    }
  }, "flushEscBatch");
  const appendLiteralRun = /* @__PURE__ */ __name((from, to) => {
    if (to <= from) {
      return;
    }
    if (to - from <= 64) {
      if (escBatch === null) {
        escBatch = [];
      }
      for (let k = from; k < to; k += 1) {
        escBatch.push(text.charCodeAt(k));
        if (escBatch.length >= JSON_ESC_BATCH_LIMIT) {
          flushEscBatch();
        }
      }
    } else {
      flushEscBatch();
      chunks.push(text.slice(from, to));
    }
  }, "appendLiteralRun");
  while (pos < len) {
    const code = text.charCodeAt(pos);
    if (code === 34) {
      if (!collectKey) {
        return { ok: true, nextPos: pos + 1, decodedKey: "", decodedCodeUnits };
      }
      if (!hasEscape) {
        return {
          ok: true,
          nextPos: pos + 1,
          decodedKey: text.slice(startPos + 1, pos),
          decodedCodeUnits
        };
      }
      appendLiteralRun(runStart, pos);
      flushEscBatch();
      return {
        ok: true,
        nextPos: pos + 1,
        decodedKey: chunks.length === 1 ? chunks[0] ?? "" : chunks.join(""),
        decodedCodeUnits
      };
    }
    if (code < 32) {
      return {
        ok: false,
        result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax")
      };
    }
    let unit = code;
    let advance = 1;
    let isEscape = false;
    if (code === 92) {
      isEscape = true;
      if (pos + 1 >= len) {
        return {
          ok: false,
          result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax")
        };
      }
      const esc = text.charCodeAt(pos + 1);
      switch (esc) {
        case 34:
          unit = 34;
          advance = 2;
          break;
        case 92:
          unit = 92;
          advance = 2;
          break;
        case 47:
          unit = 47;
          advance = 2;
          break;
        case 98:
          unit = 8;
          advance = 2;
          break;
        case 102:
          unit = 12;
          advance = 2;
          break;
        case 110:
          unit = 10;
          advance = 2;
          break;
        case 114:
          unit = 13;
          advance = 2;
          break;
        case 116:
          unit = 9;
          advance = 2;
          break;
        case 117: {
          if (pos + 5 >= len) {
            return {
              ok: false,
              result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax")
            };
          }
          const h0 = parseHexDigit(text.charCodeAt(pos + 2));
          const h1 = parseHexDigit(text.charCodeAt(pos + 3));
          const h2 = parseHexDigit(text.charCodeAt(pos + 4));
          const h3 = parseHexDigit(text.charCodeAt(pos + 5));
          if (h0 < 0 || h1 < 0 || h2 < 0 || h3 < 0) {
            return {
              ok: false,
              result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax")
            };
          }
          unit = h0 << 12 | h1 << 8 | h2 << 4 | h3;
          advance = 6;
          break;
        }
        default:
          return {
            ok: false,
            result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax")
          };
      }
      hasEscape = true;
    }
    if (unit >= 55296 && unit <= 56319) {
      utf8Bytes += 3;
      prevWasHighSurrogate = true;
    } else if (unit >= 56320 && unit <= 57343) {
      utf8Bytes += prevWasHighSurrogate ? 1 : 3;
      prevWasHighSurrogate = false;
    } else {
      prevWasHighSurrogate = false;
      utf8Bytes += unit < 128 ? 1 : unit < 2048 ? 2 : 3;
    }
    if (utf8Bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`
        )
      };
    }
    decodedCodeUnits += 1;
    const neededBytes = collectKey && hasEscape ? decodedCodeUnits * 4 : decodedCodeUnits * 2;
    if (neededBytes > remainingHeapBytes) {
      return {
        ok: false,
        result: fail(
          "PARSE_JSON_COMPLEXITY_LIMIT",
          file,
          "JSON document structural complexity exceeds limit"
        )
      };
    }
    if (isEscape && collectKey) {
      appendLiteralRun(runStart, pos);
      if (escBatch === null) {
        escBatch = [];
      }
      escBatch.push(unit);
      if (escBatch.length >= JSON_ESC_BATCH_LIMIT) {
        flushEscBatch();
      }
      runStart = pos + advance;
    }
    pos += advance;
  }
  return {
    ok: false,
    result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax")
  };
}
__name(scanJsonString, "scanJsonString");
function scanJsonNumber(text, startPos, maxScalarBytes, file) {
  const len = text.length;
  let pos = startPos;
  if (pos < len && text.charCodeAt(pos) === 45) {
    pos += 1;
  }
  if (pos >= len) {
    return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
  }
  const first = text.charCodeAt(pos);
  if (first === 48) {
    pos += 1;
  } else if (first >= 49 && first <= 57) {
    pos += 1;
    while (pos < len && isAsciiDigit(text.charCodeAt(pos))) {
      pos += 1;
    }
  } else {
    return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
  }
  if (pos < len && text.charCodeAt(pos) === 46) {
    pos += 1;
    if (pos >= len || !isAsciiDigit(text.charCodeAt(pos))) {
      return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
    }
    while (pos < len && isAsciiDigit(text.charCodeAt(pos))) {
      pos += 1;
    }
  }
  if (pos < len) {
    const exp = text.charCodeAt(pos);
    if (exp === 101 || exp === 69) {
      pos += 1;
      if (pos < len) {
        const sign = text.charCodeAt(pos);
        if (sign === 43 || sign === 45) {
          pos += 1;
        }
      }
      if (pos >= len || !isAsciiDigit(text.charCodeAt(pos))) {
        return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
      }
      while (pos < len && isAsciiDigit(text.charCodeAt(pos))) {
        pos += 1;
      }
    }
  }
  if (pos - startPos > maxScalarBytes) {
    return {
      ok: false,
      result: fail(
        "LIMIT_SCALAR_TOO_LARGE",
        file,
        `Scalar size exceeds limit of ${maxScalarBytes} bytes`
      )
    };
  }
  return { ok: true, nextPos: pos };
}
__name(scanJsonNumber, "scanJsonNumber");
function isJsonTokenDelimiter(text, idx) {
  if (idx >= text.length) {
    return true;
  }
  const code = text.charCodeAt(idx);
  return isJsonWhitespace(code) || code === 44 || code === 125 || code === 93;
}
__name(isJsonTokenDelimiter, "isJsonTokenDelimiter");
function scanJsonLiteral(literal, text, pos, maxScalarBytes, file) {
  if (!text.startsWith(literal, pos) || !isJsonTokenDelimiter(text, pos + literal.length)) {
    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  }
  if (literal.length > maxScalarBytes) {
    return fail(
      "LIMIT_SCALAR_TOO_LARGE",
      file,
      `Scalar size exceeds limit of ${maxScalarBytes} bytes`
    );
  }
  return null;
}
__name(scanJsonLiteral, "scanJsonLiteral");
function preScanJson(text, limits, file) {
  const len = text.length;
  const jsonHeapBudgetBytes = Math.max(
    MIN_DYNAMIC_HEAP_ALLOWANCE_BYTES,
    MAX_COMBINED_HEAP_BYTES - len * 2
  );
  const stack = [];
  let pos = 0;
  let entries = 0;
  let jsonHeapBytes = 0;
  let rootDone = false;
  const skipWhitespace = /* @__PURE__ */ __name(() => {
    while (pos < len && isJsonWhitespace(text.charCodeAt(pos))) {
      pos += 1;
    }
  }, "skipWhitespace");
  const onValueComplete = /* @__PURE__ */ __name(() => {
    const parent = stack[stack.length - 1];
    if (parent === void 0) {
      rootDone = true;
    } else {
      parent.phase = "expect_comma_or_end";
    }
  }, "onValueComplete");
  const scanValueAtPos = /* @__PURE__ */ __name(() => {
    if (pos >= len) {
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }
    const code = text.charCodeAt(pos);
    if (code === 123) {
      if (stack.length + 1 > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `JSON nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      stack.push({ kind: "object", phase: "expect_key_or_end", keys: /* @__PURE__ */ new Set() });
      pos += 1;
      return null;
    }
    if (code === 91) {
      if (stack.length + 1 > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `JSON nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      stack.push({ kind: "array", phase: "expect_value_or_end" });
      pos += 1;
      return null;
    }
    if (code === 34) {
      const scanned = scanJsonString(
        text,
        pos,
        false,
        limits.maxScalarBytes,
        jsonHeapBudgetBytes - jsonHeapBytes,
        file
      );
      if (!scanned.ok) {
        return scanned.result;
      }
      jsonHeapBytes += scanned.decodedCodeUnits * 2;
      if (jsonHeapBytes > jsonHeapBudgetBytes) {
        return fail(
          "PARSE_JSON_COMPLEXITY_LIMIT",
          file,
          "JSON document structural complexity exceeds limit"
        );
      }
      pos = scanned.nextPos;
      onValueComplete();
      return null;
    }
    if (code === 45 || isAsciiDigit(code)) {
      const scanned = scanJsonNumber(text, pos, limits.maxScalarBytes, file);
      if (!scanned.ok) {
        return scanned.result;
      }
      pos = scanned.nextPos;
      onValueComplete();
      return null;
    }
    if (code === 116) {
      const err = scanJsonLiteral("true", text, pos, limits.maxScalarBytes, file);
      if (err !== null) {
        return err;
      }
      pos += 4;
      onValueComplete();
      return null;
    }
    if (code === 102) {
      const err = scanJsonLiteral("false", text, pos, limits.maxScalarBytes, file);
      if (err !== null) {
        return err;
      }
      pos += 5;
      onValueComplete();
      return null;
    }
    if (code === 110) {
      const err = scanJsonLiteral("null", text, pos, limits.maxScalarBytes, file);
      if (err !== null) {
        return err;
      }
      pos += 4;
      onValueComplete();
      return null;
    }
    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  }, "scanValueAtPos");
  const scanObjectKey = /* @__PURE__ */ __name((frame) => {
    if (pos >= len || text.charCodeAt(pos) !== 34) {
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }
    const scanned = scanJsonString(
      text,
      pos,
      true,
      limits.maxScalarBytes,
      jsonHeapBudgetBytes - jsonHeapBytes,
      file
    );
    if (!scanned.ok) {
      return scanned.result;
    }
    jsonHeapBytes += scanned.decodedCodeUnits * 2;
    if (jsonHeapBytes > jsonHeapBudgetBytes) {
      return fail(
        "PARSE_JSON_COMPLEXITY_LIMIT",
        file,
        "JSON document structural complexity exceeds limit"
      );
    }
    if (frame.keys.has(scanned.decodedKey)) {
      return fail("PARSE_DUPLICATE_KEY", file, "Duplicate JSON object key");
    }
    frame.keys.add(scanned.decodedKey);
    entries += 1;
    if (entries > limits.maxEntries) {
      return fail("LIMIT_ENTRIES_EXCEEDED", file, `JSON entry count exceeds limit of ${limits.maxEntries}`);
    }
    pos = scanned.nextPos;
    frame.phase = "expect_colon";
    return null;
  }, "scanObjectKey");
  while (true) {
    skipWhitespace();
    const top = stack[stack.length - 1];
    if (top === void 0) {
      if (rootDone) {
        return pos === len ? null : fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
      }
      const err = scanValueAtPos();
      if (err !== null) {
        return err;
      }
      continue;
    }
    if (pos >= len) {
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }
    const code = text.charCodeAt(pos);
    if (top.kind === "object") {
      if (top.phase === "expect_key_or_end") {
        if (code === 125) {
          pos += 1;
          stack.pop();
          onValueComplete();
          continue;
        }
        const err = scanObjectKey(top);
        if (err !== null) {
          return err;
        }
        continue;
      }
      if (top.phase === "expect_colon") {
        if (code !== 58) {
          return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
        }
        pos += 1;
        top.phase = "expect_value";
        continue;
      }
      if (top.phase === "expect_value") {
        const err = scanValueAtPos();
        if (err !== null) {
          return err;
        }
        continue;
      }
      if (code === 44) {
        pos += 1;
        skipWhitespace();
        const err = scanObjectKey(top);
        if (err !== null) {
          return err;
        }
        continue;
      }
      if (code === 125) {
        pos += 1;
        stack.pop();
        onValueComplete();
        continue;
      }
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }
    if (top.phase === "expect_value_or_end") {
      if (code === 93) {
        pos += 1;
        stack.pop();
        onValueComplete();
        continue;
      }
      entries += 1;
      if (entries > limits.maxEntries) {
        return fail("LIMIT_ENTRIES_EXCEEDED", file, `JSON entry count exceeds limit of ${limits.maxEntries}`);
      }
      const err = scanValueAtPos();
      if (err !== null) {
        return err;
      }
      continue;
    }
    if (code === 44) {
      pos += 1;
      skipWhitespace();
      if (pos >= len || text.charCodeAt(pos) === 93) {
        return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
      }
      entries += 1;
      if (entries > limits.maxEntries) {
        return fail("LIMIT_ENTRIES_EXCEEDED", file, `JSON entry count exceeds limit of ${limits.maxEntries}`);
      }
      const err = scanValueAtPos();
      if (err !== null) {
        return err;
      }
      continue;
    }
    if (code === 93) {
      pos += 1;
      stack.pop();
      onValueComplete();
      continue;
    }
    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  }
}
__name(preScanJson, "preScanJson");
function toNullProtoValue(raw, yamlMode, file) {
  const invalidCode = yamlMode ? "PARSE_YAML_INVALID_VALUE" : "PARSE_JSON_SYNTAX";
  const invalidMessage = yamlMode ? "Invalid YAML value" : "Invalid JSON syntax";
  const rootHolder = [null];
  const stack = [{ target: rootHolder, key: 0, raw }];
  while (stack.length > 0) {
    const task = stack.pop();
    if (task === void 0) {
      break;
    }
    const val = task.raw;
    let materialized;
    if (val === null || typeof val === "string" || typeof val === "boolean") {
      materialized = val;
    } else if (typeof val === "number") {
      if (!Number.isFinite(val)) {
        return fail(invalidCode, file, invalidMessage);
      }
      materialized = val;
    } else if (Array.isArray(val)) {
      const arr = new Array(val.length);
      for (let i = val.length - 1; i >= 0; i -= 1) {
        stack.push({ target: arr, key: i, raw: val[i] });
      }
      materialized = arr;
    } else if (yamlMode && val instanceof Map) {
      const obj = /* @__PURE__ */ Object.create(null);
      for (const [k, v] of val.entries()) {
        if (typeof k !== "string") {
          return fail("PARSE_YAML_NON_STRING_KEY", file, "YAML mapping keys must be strings");
        }
        stack.push({ target: obj, key: k, raw: v });
      }
      materialized = obj;
    } else if (!yamlMode && typeof val === "object") {
      const obj = /* @__PURE__ */ Object.create(null);
      const record = val;
      const keys = Object.keys(record);
      for (let i = keys.length - 1; i >= 0; i -= 1) {
        const k = keys[i];
        if (k !== void 0 && Object.hasOwn(record, k)) {
          stack.push({ target: obj, key: k, raw: record[k] });
        }
      }
      materialized = obj;
    } else {
      return fail(invalidCode, file, invalidMessage);
    }
    if (Array.isArray(task.target)) {
      task.target[task.key] = materialized;
    } else {
      task.target[task.key] = materialized;
    }
  }
  return { ok: true, value: rootHolder[0] ?? null };
}
__name(toNullProtoValue, "toNullProtoValue");
function parseSafeJson(text, file, options) {
  const resolved = resolveLimits(options, file);
  if (!resolved.ok) {
    return resolved.result;
  }
  const { limits } = resolved;
  const sizeCheck = checkFileSize(Buffer.byteLength(text, "utf8"), limits.maxFileBytes);
  if (!sizeCheck.ok) {
    return fail(sizeCheck.code, file, `File size exceeds limit of ${limits.maxFileBytes} bytes`);
  }
  const scanError = preScanJson(text, limits, file);
  if (scanError !== null) {
    return scanError;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  }
  return toNullProtoValue(parsed, false, file);
}
__name(parseSafeJson, "parseSafeJson");
function validateYamlSourceChars(text, file) {
  const len = text.length;
  for (let i = 0; i < len; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 32) {
      if (code === 9 || code === 10 || code === 13) {
        continue;
      }
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    if (code === 127 || code >= 128 && code <= 159 || code === 65534 || code === 65535) {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    if (code >= 55296 && code <= 56319) {
      if (i + 1 >= len) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      const next = text.charCodeAt(i + 1);
      if (next < 56320 || next > 57343) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      i += 1;
    } else if (code >= 56320 && code <= 57343) {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
  }
  return null;
}
__name(validateYamlSourceChars, "validateYamlSourceChars");
function addUtf8CodeUnitBytes(code, prevWasHighSurrogate) {
  if (code >= 55296 && code <= 56319) {
    return { bytes: 3, isHighSurrogate: true };
  }
  if (code >= 56320 && code <= 57343) {
    return { bytes: prevWasHighSurrogate ? 1 : 3, isHighSurrogate: false };
  }
  return { bytes: code < 128 ? 1 : code < 2048 ? 2 : 3, isHighSurrogate: false };
}
__name(addUtf8CodeUnitBytes, "addUtf8CodeUnitBytes");
function addUtf8CodePointBytes(codePoint) {
  if (codePoint < 128) return 1;
  if (codePoint < 2048) return 2;
  if (codePoint < 65536) return 3;
  return 4;
}
__name(addUtf8CodePointBytes, "addUtf8CodePointBytes");
function countSliceUtf8Bytes(source, start, end, limit) {
  let bytes = 0;
  let prevHigh = false;
  for (let i = start; i < end; i += 1) {
    const step = addUtf8CodeUnitBytes(source.charCodeAt(i), prevHigh);
    bytes += step.bytes;
    prevHigh = step.isHighSurrogate;
    if (bytes > limit) {
      return bytes;
    }
  }
  return bytes;
}
__name(countSliceUtf8Bytes, "countSliceUtf8Bytes");
function countFoldedSliceUtf8Bytes(source, start, end, maxScalarBytes) {
  let pos = start;
  let nlIdx = source.indexOf("\n", pos);
  if (nlIdx === -1 || nlIdx >= end) {
    return countSliceUtf8Bytes(source, start, end, maxScalarBytes);
  }
  let bytes = 0;
  let lineEnd = nlIdx;
  if (lineEnd > pos && source.charCodeAt(lineEnd - 1) === 13) {
    lineEnd -= 1;
  }
  while (lineEnd > pos) {
    const c = source.charCodeAt(lineEnd - 1);
    if (c === 32 || c === 9) {
      lineEnd -= 1;
    } else {
      break;
    }
  }
  bytes += countSliceUtf8Bytes(source, pos, lineEnd, maxScalarBytes - bytes);
  if (bytes > maxScalarBytes) {
    return bytes;
  }
  let sepBytes = 1;
  let sepIsNewline = false;
  pos = nlIdx + 1;
  while (pos < end) {
    nlIdx = source.indexOf("\n", pos);
    if (nlIdx === -1 || nlIdx >= end) {
      break;
    }
    let lStart = pos;
    let lEnd = nlIdx;
    if (lEnd > lStart && source.charCodeAt(lEnd - 1) === 13) {
      lEnd -= 1;
    }
    while (lStart < lEnd) {
      const c = source.charCodeAt(lStart);
      if (c === 32 || c === 9) {
        lStart += 1;
      } else {
        break;
      }
    }
    while (lEnd > lStart) {
      const c = source.charCodeAt(lEnd - 1);
      if (c === 32 || c === 9) {
        lEnd -= 1;
      } else {
        break;
      }
    }
    if (lStart === lEnd) {
      if (sepIsNewline) {
        bytes += 1;
        if (bytes > maxScalarBytes) {
          return bytes;
        }
      } else {
        sepIsNewline = true;
        sepBytes = 1;
      }
    } else {
      bytes += sepBytes;
      if (bytes > maxScalarBytes) {
        return bytes;
      }
      bytes += countSliceUtf8Bytes(source, lStart, lEnd, maxScalarBytes - bytes);
      if (bytes > maxScalarBytes) {
        return bytes;
      }
      sepIsNewline = false;
      sepBytes = 1;
    }
    pos = nlIdx + 1;
  }
  let lastStart = pos;
  while (lastStart < end) {
    const c = source.charCodeAt(lastStart);
    if (c === 32 || c === 9) {
      lastStart += 1;
    } else {
      break;
    }
  }
  bytes += sepBytes;
  if (bytes > maxScalarBytes) {
    return bytes;
  }
  bytes += countSliceUtf8Bytes(source, lastStart, end, maxScalarBytes - bytes);
  return bytes;
}
__name(countFoldedSliceUtf8Bytes, "countFoldedSliceUtf8Bytes");
function checkYamlSingleQuotedScalar(source, maxScalarBytes, file) {
  if (source.length < 2 || source.charCodeAt(source.length - 1) !== 39) {
    return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
  }
  const end = source.length - 1;
  let pos = 1;
  let bytes = 0;
  let prevHigh = false;
  const firstNl = source.indexOf("\n", 1);
  if (firstNl !== -1 && firstNl < end) {
    let escapedPairs = 0;
    let i = 1;
    while (i < end - 1) {
      if (source.charCodeAt(i) === 39 && source.charCodeAt(i + 1) === 39) {
        escapedPairs += 1;
        i += 2;
      } else {
        i += 1;
      }
    }
    const foldedBytes = countFoldedSliceUtf8Bytes(source, 1, end, maxScalarBytes + escapedPairs);
    const decodedBytes = foldedBytes - escapedPairs;
    if (decodedBytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`
        )
      };
    }
    return { ok: true, decodedBytes };
  }
  while (pos < end) {
    const code = source.charCodeAt(pos);
    if (code === 39 && pos + 1 < end && source.charCodeAt(pos + 1) === 39) {
      bytes += 1;
      prevHigh = false;
      pos += 2;
    } else {
      const step = addUtf8CodeUnitBytes(code, prevHigh);
      bytes += step.bytes;
      prevHigh = step.isHighSurrogate;
      pos += 1;
    }
    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`
        )
      };
    }
  }
  return { ok: true, decodedBytes: bytes };
}
__name(checkYamlSingleQuotedScalar, "checkYamlSingleQuotedScalar");
function checkYamlDoubleQuotedScalar(source, maxScalarBytes, file) {
  if (source.length < 2 || source.charCodeAt(source.length - 1) !== 34) {
    return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
  }
  const end = source.length - 1;
  let bytes = 0;
  let prevHigh = false;
  for (let i = 1; i < end; i += 1) {
    const code = source.charCodeAt(i);
    if (code === 13 && i + 1 < end && source.charCodeAt(i + 1) === 10) {
      continue;
    }
    if (code === 10) {
      let offset = i;
      let foldNewlines = 0;
      while (offset + 1 < end) {
        let j = offset + 1;
        while (j < end) {
          const ws = source.charCodeAt(j);
          if (ws === 32 || ws === 9) {
            j += 1;
          } else {
            break;
          }
        }
        if (j < end && source.charCodeAt(j) === 10) {
          foldNewlines += 1;
          offset = j;
        } else if (j + 1 < end && source.charCodeAt(j) === 13 && source.charCodeAt(j + 1) === 10) {
          foldNewlines += 1;
          offset = j + 1;
        } else {
          offset = j - 1;
          break;
        }
      }
      bytes += foldNewlines > 0 ? foldNewlines : 1;
      prevHigh = false;
      i = offset;
    } else if (code === 92) {
      if (i + 1 >= end) {
        return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
      }
      i += 1;
      const esc = source.charCodeAt(i);
      if (esc === 10) {
        while (i + 1 < end) {
          const ws = source.charCodeAt(i + 1);
          if (ws === 32 || ws === 9) {
            i += 1;
          } else {
            break;
          }
        }
        continue;
      }
      if (esc === 13 && i + 1 < end && source.charCodeAt(i + 1) === 10) {
        i += 1;
        while (i + 1 < end) {
          const ws = source.charCodeAt(i + 1);
          if (ws === 32 || ws === 9) {
            i += 1;
          } else {
            break;
          }
        }
        continue;
      }
      if (esc === 120 || esc === 117 || esc === 85) {
        const hexLen = esc === 120 ? 2 : esc === 117 ? 4 : 8;
        if (i + hexLen >= end) {
          return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
        }
        let cp = 0;
        for (let k = 1; k <= hexLen; k += 1) {
          const d = parseHexDigit(source.charCodeAt(i + k));
          if (d < 0) {
            return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
          }
          cp = cp * 16 + d;
        }
        i += hexLen;
        if (cp > 1114111) {
          return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
        }
        if (cp >= 55296 && cp <= 57343) {
          const step = addUtf8CodeUnitBytes(cp, prevHigh);
          bytes += step.bytes;
          prevHigh = step.isHighSurrogate;
        } else {
          bytes += addUtf8CodePointBytes(cp);
          prevHigh = false;
        }
      } else {
        let unit = -1;
        switch (esc) {
          case 48:
            unit = 0;
            break;
          // \0
          case 97:
            unit = 7;
            break;
          // \a
          case 98:
            unit = 8;
            break;
          // \b
          case 116:
          // \t
          case 9:
            unit = 9;
            break;
          case 110:
            unit = 10;
            break;
          // \n
          case 118:
            unit = 11;
            break;
          // \v
          case 102:
            unit = 12;
            break;
          // \f
          case 114:
            unit = 13;
            break;
          // \r
          case 101:
            unit = 27;
            break;
          // \e
          case 32:
            unit = 32;
            break;
          // \ 
          case 34:
            unit = 34;
            break;
          // \"
          case 47:
            unit = 47;
            break;
          // \/
          case 92:
            unit = 92;
            break;
          // \\
          case 78:
            unit = 133;
            break;
          // \N
          case 95:
            unit = 160;
            break;
          // \_
          case 76:
            unit = 8232;
            break;
          // \L
          case 80:
            unit = 8233;
            break;
          // \P
          default:
            return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
        }
        bytes += addUtf8CodePointBytes(unit);
        prevHigh = false;
      }
    } else if (code === 32 || code === 9) {
      const wsStart = i;
      while (i + 1 < end) {
        const ws = source.charCodeAt(i + 1);
        if (ws === 32 || ws === 9) {
          i += 1;
        } else {
          break;
        }
      }
      const next = i + 1 < end ? source.charCodeAt(i + 1) : -1;
      const next2 = i + 2 < end ? source.charCodeAt(i + 2) : -1;
      if (next !== 10 && !(next === 13 && next2 === 10)) {
        bytes += i - wsStart + 1;
        prevHigh = false;
      }
    } else {
      const step = addUtf8CodeUnitBytes(code, prevHigh);
      bytes += step.bytes;
      prevHigh = step.isHighSurrogate;
    }
    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`
        )
      };
    }
  }
  return { ok: true, decodedBytes: bytes };
}
__name(checkYamlDoubleQuotedScalar, "checkYamlDoubleQuotedScalar");
function parseBlockScalarHeaderMeta(headerSource) {
  if (headerSource === void 0 || headerSource.length === 0) {
    return { folded: false, indent: 0, chomp: "" };
  }
  const folded = headerSource.charCodeAt(0) === 62;
  let indent = 0;
  let chomp = "";
  for (let i = 1; i < headerSource.length; i += 1) {
    const c = headerSource.charCodeAt(i);
    if (chomp === "" && (c === 45 || c === 43)) {
      chomp = c === 45 ? "-" : "+";
    } else if (indent === 0 && c >= 49 && c <= 57) {
      indent = c - 48;
    }
  }
  return { folded, indent, chomp };
}
__name(parseBlockScalarHeaderMeta, "parseBlockScalarHeaderMeta");
function checkBlockScalarLimits(source, headerSource, parentIndent, maxScalarBytes, maxLines, file) {
  if (source.length === 0) {
    return { ok: true, compositionOps: 0, copiedBytes: 0 };
  }
  const header = parseBlockScalarHeaderMeta(headerSource);
  let lineCount = 0;
  let actualLineCount = 0;
  let contentStart = -1;
  let chompStart = 0;
  let trimIndent = parentIndent + header.indent;
  let pos = 0;
  while (pos <= source.length) {
    const nl = source.indexOf("\n", pos);
    const lineEnd = nl === -1 ? source.length : nl;
    const isSyntheticTerminal = pos === source.length && nl === -1;
    let indentLen = 0;
    while (pos + indentLen < lineEnd && source.charCodeAt(pos + indentLen) === 32) {
      indentLen += 1;
    }
    const contentLen = lineEnd - (pos + indentLen) - (lineEnd > pos + indentLen && source.charCodeAt(lineEnd - 1) === 13 ? 1 : 0);
    if (contentLen === 0) {
      if (contentStart === -1 && header.indent === 0 && indentLen > trimIndent) {
        trimIndent = indentLen;
      }
    } else {
      if (contentStart === -1) {
        contentStart = lineCount;
        if (header.indent === 0) {
          trimIndent = indentLen;
        }
      }
      chompStart = lineCount + 1;
    }
    lineCount += 1;
    if (!isSyntheticTerminal) {
      actualLineCount += 1;
      if (actualLineCount > maxLines) {
        return {
          ok: false,
          result: fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${maxScalarBytes} bytes`
          )
        };
      }
    }
    if (nl === -1) {
      break;
    }
    pos = nl + 1;
  }
  if (contentStart === -1) {
    const emptyDecodedBytes = header.chomp === "+" ? Math.max(1, lineCount - 1) : 0;
    if (emptyDecodedBytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`
        )
      };
    }
    if (actualLineCount > 1) {
      return {
        ok: true,
        compositionOps: Math.max(actualLineCount * BLOCK_SCALAR_OPS_PER_LINE, emptyDecodedBytes),
        copiedBytes: 0
      };
    }
    if (header.chomp !== "-") {
      return { ok: true, compositionOps: 0, copiedBytes: emptyDecodedBytes * 2 };
    }
    return { ok: true, compositionOps: 0, copiedBytes: 0 };
  }
  pos = 0;
  let lineIdx = 0;
  let effectiveChompStart = chompStart;
  while (pos <= source.length) {
    const nl = source.indexOf("\n", pos);
    const lineEnd = nl === -1 ? source.length : nl;
    if (lineIdx >= chompStart) {
      let indentLen = 0;
      while (pos + indentLen < lineEnd && source.charCodeAt(pos + indentLen) === 32) {
        indentLen += 1;
      }
      if (indentLen > trimIndent) {
        effectiveChompStart = lineIdx + 1;
      }
    }
    lineIdx += 1;
    if (nl === -1) {
      break;
    }
    pos = nl + 1;
  }
  let bytes = 0;
  let sepIsNewline = false;
  let sepIsSpace = false;
  let prevMoreIndented = false;
  let lastByteIsNewline = false;
  let singleLineHasKeptIndent = false;
  pos = 0;
  lineIdx = 0;
  while (pos <= source.length) {
    const nl = source.indexOf("\n", pos);
    const lineEnd = nl === -1 ? source.length : nl;
    let indentLen = 0;
    while (pos + indentLen < lineEnd && source.charCodeAt(pos + indentLen) === 32) {
      indentLen += 1;
    }
    let contentStartPos = pos + indentLen;
    let contentEndPos = lineEnd;
    if (contentEndPos > contentStartPos && source.charCodeAt(contentEndPos - 1) === 13) {
      contentEndPos -= 1;
    }
    const contentLen = contentEndPos - contentStartPos;
    const keptIndent = Math.max(0, indentLen - trimIndent);
    if (lineIdx < contentStart) {
      bytes += keptIndent + 1;
      lastByteIsNewline = true;
    } else if (lineIdx < effectiveChompStart) {
      const effectiveKeptIndent = contentLen > 0 && indentLen < trimIndent ? 0 : keptIndent;
      if (effectiveKeptIndent > 0) {
        singleLineHasKeptIndent = true;
      }
      if (!header.folded) {
        if (sepIsNewline) {
          bytes += 1;
        }
        bytes += effectiveKeptIndent;
        if (contentLen > 0) {
          bytes += countSliceUtf8Bytes(source, contentStartPos, contentEndPos, maxScalarBytes - bytes);
          lastByteIsNewline = false;
        } else {
          lastByteIsNewline = effectiveKeptIndent === 0 ? sepIsNewline || lastByteIsNewline : false;
        }
        sepIsNewline = true;
        sepIsSpace = false;
      } else if (indentLen > trimIndent || contentLen > 0 && source.charCodeAt(contentStartPos) === 9) {
        if (sepIsSpace) {
          bytes += 1;
        } else if (!prevMoreIndented && sepIsNewline) {
          bytes += 2;
        } else if (sepIsNewline) {
          bytes += 1;
        }
        bytes += effectiveKeptIndent;
        if (contentLen > 0) {
          bytes += countSliceUtf8Bytes(source, contentStartPos, contentEndPos, maxScalarBytes - bytes);
          lastByteIsNewline = false;
        } else {
          lastByteIsNewline = effectiveKeptIndent === 0;
        }
        sepIsNewline = true;
        sepIsSpace = false;
        prevMoreIndented = true;
      } else if (contentLen === 0) {
        if (sepIsNewline) {
          bytes += 1;
          lastByteIsNewline = true;
        } else {
          sepIsNewline = true;
          sepIsSpace = false;
        }
      } else {
        if (sepIsNewline || sepIsSpace) {
          bytes += 1;
        }
        bytes += countSliceUtf8Bytes(source, contentStartPos, contentEndPos, maxScalarBytes - bytes);
        lastByteIsNewline = false;
        sepIsSpace = true;
        sepIsNewline = false;
        prevMoreIndented = false;
      }
    } else if (header.chomp === "+") {
      bytes += 1 + keptIndent;
      lastByteIsNewline = keptIndent === 0;
    }
    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`
        )
      };
    }
    lineIdx += 1;
    if (nl === -1) {
      break;
    }
    pos = nl + 1;
  }
  if (header.chomp === "" || header.chomp === "+" && !lastByteIsNewline) {
    bytes += 1;
    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`
        )
      };
    }
  }
  if (actualLineCount > 1) {
    return {
      ok: true,
      compositionOps: Math.max(actualLineCount * BLOCK_SCALAR_OPS_PER_LINE, bytes),
      copiedBytes: 0
    };
  }
  if (header.chomp !== "-" || singleLineHasKeptIndent) {
    return { ok: true, compositionOps: 0, copiedBytes: bytes * 2 };
  }
  return { ok: true, compositionOps: 0, copiedBytes: 0 };
}
__name(checkBlockScalarLimits, "checkBlockScalarLimits");
function isYamlTriviaToken(token) {
  if (token.length === 0) {
    return false;
  }
  const c = token.charCodeAt(0);
  return c === 32 || c === 9 || c === 35 || token === "\n" || token === "\r\n";
}
__name(isYamlTriviaToken, "isYamlTriviaToken");
function isYamlContainerToken(token) {
  return token.type === "block-map" || token.type === "block-seq" || token.type === "flow-collection";
}
__name(isYamlContainerToken, "isYamlContainerToken");
function getItemStartLen(item) {
  return "start" in item && Array.isArray(item.start) ? item.start.length : 0;
}
__name(getItemStartLen, "getItemStartLen");
function isSemanticCollectionItem(frameType, item, startFrom = 0) {
  if ("key" in item && item.key !== void 0) {
    return true;
  }
  if ("value" in item && item.value !== void 0) {
    return true;
  }
  if ("sep" in item && item.sep !== void 0 && item.sep.length > 0) {
    return true;
  }
  if ((frameType === "block-seq" || frameType === "block-map") && "start" in item && Array.isArray(item.start)) {
    const begin = startFrom > item.start.length ? 0 : startFrom;
    for (let i = begin; i < item.start.length; i += 1) {
      const st = item.start[i];
      if (st !== void 0 && (st.type === "seq-item-ind" || st.type === "explicit-key-ind")) {
        return true;
      }
    }
  }
  return false;
}
__name(isSemanticCollectionItem, "isSemanticCollectionItem");
function trimAsciiSpaceTab(value) {
  let start = 0;
  let end = value.length;
  while (start < end) {
    const c = value.charCodeAt(start);
    if (c === 32 || c === 9) {
      start += 1;
    } else {
      break;
    }
  }
  while (end > start) {
    const c = value.charCodeAt(end - 1);
    if (c === 32 || c === 9) {
      end -= 1;
    } else {
      break;
    }
  }
  return value.slice(start, end);
}
__name(trimAsciiSpaceTab, "trimAsciiSpaceTab");
function parseYamlStreamBounded(text, limits, file, dynamicHeapBudgetBytes) {
  const lexer = new import_yaml.Lexer();
  const parser = new import_yaml.Parser();
  const cstTokens = [];
  const indicatorLimit = limits.maxEntries * 3 + 3;
  const totalTriviaLimit = Math.max(65536, limits.maxEntries * 8);
  const totalLexemeLimit = Math.max(65536, limits.maxEntries * 20);
  const maxConsecutiveProps = limits.maxDepth * 2 + 2;
  const seenTagHandles = /* @__PURE__ */ new Map();
  const seenCollectionState = /* @__PURE__ */ new WeakMap();
  const liveSemanticLimit = limits.maxEntries + limits.maxDepth + 1;
  const liveRawLimit = limits.maxEntries * 2 + limits.maxDepth + 16;
  let indicatorCount = 0;
  let consecutiveTrivia = 0;
  let totalTrivia = 0;
  let totalLexemes = 0;
  let directiveCount = 0;
  let liveSemanticItems = 0;
  let liveRawItems = 0;
  let scalarCompositionOps = 0;
  let dynamicHeapBytes = 0;
  const chargeCompositionOps = /* @__PURE__ */ __name((ops) => {
    scalarCompositionOps += ops;
    dynamicHeapBytes += ops * COMPOSITION_OP_BYTES;
    return scalarCompositionOps <= MAX_SCALAR_COMPOSITION_OPS && dynamicHeapBytes <= dynamicHeapBudgetBytes;
  }, "chargeCompositionOps");
  let lineHasAnchor = false;
  let lineHasTag = false;
  let consecutiveProps = 0;
  let prevWasScalarMarker = false;
  let seenDocument = false;
  let seenYamlDirective = false;
  let hasPendingDirectives = false;
  let activeScalarToken = null;
  let activeScalarLexemes = 0;
  const processCstToken = /* @__PURE__ */ __name((cstToken) => {
    if (cstToken.type === "error") {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    if (cstToken.type === "directive") {
      directiveCount += 1;
      if (seenDocument || directiveCount > MAX_YAML_DIRECTIVES) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      dynamicHeapBytes += cstToken.source.length * 2;
      if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
        return fail(
          "PARSE_YAML_COMPLEXITY_LIMIT",
          file,
          "YAML document structural complexity exceeds limit"
        );
      }
      const parts = trimAsciiSpaceTab(cstToken.source).split(/[ \t]+/, 4);
      const name = parts[0];
      if (name === "%YAML") {
        const version = parts[1];
        if (seenYamlDirective || parts.length !== 2 || version !== "1.1" && version !== "1.2") {
          return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
        }
        seenYamlDirective = true;
      } else if (name === "%TAG") {
        const handle = parts[1];
        const prefix = parts[2];
        if (parts.length !== 3 || handle === void 0 || prefix === void 0 || !isValidYamlTagHandle(handle) || !isValidYamlTagPrefix(prefix) || seenTagHandles.has(handle)) {
          return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
        }
        seenTagHandles.set(handle, prefix.length);
      } else {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      hasPendingDirectives = true;
      if (cstTokens.length >= MAX_TOP_LEVEL_CST_TOKENS) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      cstTokens.push(cstToken);
      return null;
    }
    if (cstToken.type === "document") {
      if (seenDocument) {
        return fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed");
      }
      if (hasPendingDirectives && !cstToken.start.some((st) => st.type === "doc-start")) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      seenDocument = true;
      hasPendingDirectives = false;
      if (cstTokens.length >= MAX_TOP_LEVEL_CST_TOKENS) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      cstTokens.push(cstToken);
      return null;
    }
    if (cstTokens.length >= MAX_TOP_LEVEL_CST_TOKENS) {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    cstTokens.push(cstToken);
    return null;
  }, "processCstToken");
  try {
    for (const lexeme of lexer.lex(text)) {
      totalLexemes += 1;
      const allowedLexemes = Math.min(totalLexemeLimit, MAX_INITIAL_LEXEMES + liveSemanticItems * 20);
      if (totalLexemes > allowedLexemes) {
        return {
          ok: false,
          result: fail(
            "PARSE_YAML_COMPLEXITY_LIMIT",
            file,
            "YAML document structural complexity exceeds limit"
          )
        };
      }
      if (prevWasScalarMarker) {
        prevWasScalarMarker = false;
        consecutiveTrivia = 0;
        lineHasAnchor = false;
        lineHasTag = false;
        consecutiveProps = 0;
        const top = parser.stack[parser.stack.length - 1];
        if (top !== void 0 && top.type === "block-scalar") {
          const parent = parser.stack[parser.stack.length - 2];
          const parentIndent = parent !== void 0 && "indent" in parent && typeof parent.indent === "number" ? parent.indent : 0;
          const headerTok = top.props[0];
          const headerSource = headerTok !== void 0 && "source" in headerTok && typeof headerTok.source === "string" ? headerTok.source : void 0;
          const blockCheck = checkBlockScalarLimits(
            lexeme,
            headerSource,
            parentIndent,
            limits.maxScalarBytes,
            MAX_BLOCK_SCALAR_LINES,
            file
          );
          if (!blockCheck.ok) {
            return { ok: false, result: blockCheck.result };
          }
          if (blockCheck.compositionOps > 0 && !chargeCompositionOps(blockCheck.compositionOps)) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit"
              )
            };
          }
          dynamicHeapBytes += blockCheck.copiedBytes;
          if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit"
              )
            };
          }
        } else if (lexeme.includes("\n")) {
          const decodedBytes = countFoldedSliceUtf8Bytes(
            lexeme,
            0,
            lexeme.length,
            limits.maxScalarBytes
          );
          if (decodedBytes > limits.maxScalarBytes) {
            return {
              ok: false,
              result: fail(
                "LIMIT_SCALAR_TOO_LARGE",
                file,
                `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
              )
            };
          }
          if (!chargeCompositionOps(decodedBytes)) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit"
              )
            };
          }
        } else if (Buffer.byteLength(lexeme, "utf8") > limits.maxScalarBytes) {
          return {
            ok: false,
            result: fail(
              "LIMIT_SCALAR_TOO_LARGE",
              file,
              `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
            )
          };
        }
      } else if (lexeme === "") {
        prevWasScalarMarker = true;
        consecutiveTrivia = 0;
        lineHasAnchor = false;
        lineHasTag = false;
        consecutiveProps = 0;
      } else {
        const firstCode = lexeme.length > 0 ? lexeme.charCodeAt(0) : -1;
        if (isYamlTriviaToken(lexeme)) {
          consecutiveTrivia += 1;
          totalTrivia += 1;
          if (lexeme === "\n" || lexeme === "\r\n") {
            lineHasAnchor = false;
            lineHasTag = false;
          }
          if (consecutiveTrivia > MAX_CONSECUTIVE_TRIVIA) {
            const top = parser.stack[parser.stack.length - 1];
            return {
              ok: false,
              result: top !== void 0 && top.type === "block-scalar" ? fail(
                "LIMIT_SCALAR_TOO_LARGE",
                file,
                `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
              ) : fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit"
              )
            };
          }
          const allowedTrivia = Math.min(
            totalTriviaLimit,
            MAX_INITIAL_TRIVIA + (liveSemanticItems + 1) * 8
          );
          if (totalTrivia > allowedTrivia) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit"
              )
            };
          }
        } else if (firstCode === 38) {
          consecutiveTrivia = 0;
          if (lineHasAnchor) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
            };
          }
          lineHasAnchor = true;
          consecutiveProps += 1;
          if (consecutiveProps > maxConsecutiveProps) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
            };
          }
        } else if (firstCode === 33) {
          consecutiveTrivia = 0;
          if (lexeme.startsWith("!<")) {
            if (lexeme.length <= 3 || lexeme.length > MAX_ALLOWED_CORE_VERBATIM_TAG_LENGTH || !lexeme.endsWith(">") || !ALLOWED_CORE_YAML_TAGS.has(lexeme.slice(2, -1))) {
              return {
                ok: false,
                result: fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag")
              };
            }
          } else {
            dynamicHeapBytes += lexeme.length * 4;
            if (lexeme.length > limits.maxScalarBytes || dynamicHeapBytes > dynamicHeapBudgetBytes) {
              return {
                ok: false,
                result: fail(
                  "PARSE_YAML_COMPLEXITY_LIMIT",
                  file,
                  "YAML document structural complexity exceeds limit"
                )
              };
            }
            const lastBang = lexeme.lastIndexOf("!");
            const handle = lastBang >= 0 ? lexeme.slice(0, lastBang + 1) : "!";
            const prefixLen = seenTagHandles.get(handle) ?? (handle === "!!" ? 18 : 0);
            dynamicHeapBytes += prefixLen * 2;
            if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
              return {
                ok: false,
                result: fail(
                  "PARSE_YAML_COMPLEXITY_LIMIT",
                  file,
                  "YAML document structural complexity exceeds limit"
                )
              };
            }
            if (lexeme.includes("%")) {
              return {
                ok: false,
                result: fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag")
              };
            }
          }
          if (lineHasTag) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
            };
          }
          lineHasTag = true;
          consecutiveProps += 1;
          if (consecutiveProps > maxConsecutiveProps) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
            };
          }
        } else {
          consecutiveTrivia = 0;
          lineHasAnchor = false;
          lineHasTag = false;
          consecutiveProps = 0;
        }
        if (lexeme === "," || lexeme === ":" || lexeme === "-" || lexeme === "?") {
          indicatorCount += 1;
          if (indicatorCount > indicatorLimit) {
            return {
              ok: false,
              result: fail(
                "LIMIT_ENTRIES_EXCEEDED",
                file,
                `YAML entry count exceeds limit of ${limits.maxEntries}`
              )
            };
          }
        }
        if (firstCode === 34) {
          if (lexeme.length < 2 || lexeme.charCodeAt(lexeme.length - 1) !== 34) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
            };
          }
          let decodedBytes;
          if (!lexeme.includes("\\") && !lexeme.includes("\n")) {
            decodedBytes = Buffer.byteLength(lexeme, "utf8") - 2;
            if (decodedBytes > limits.maxScalarBytes) {
              return {
                ok: false,
                result: fail(
                  "LIMIT_SCALAR_TOO_LARGE",
                  file,
                  `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
                )
              };
            }
          } else {
            const dqCheck = checkYamlDoubleQuotedScalar(lexeme, limits.maxScalarBytes, file);
            if (!dqCheck.ok) {
              return { ok: false, result: dqCheck.result };
            }
            decodedBytes = dqCheck.decodedBytes;
          }
          if (!chargeCompositionOps(decodedBytes)) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit"
              )
            };
          }
        } else if (firstCode === 39) {
          if (lexeme.length < 2 || lexeme.charCodeAt(lexeme.length - 1) !== 39) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
            };
          }
          if (!lexeme.includes("''") && !lexeme.includes("\n")) {
            if (Buffer.byteLength(lexeme, "utf8") - 2 > limits.maxScalarBytes) {
              return {
                ok: false,
                result: fail(
                  "LIMIT_SCALAR_TOO_LARGE",
                  file,
                  `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
                )
              };
            }
          } else {
            const sqCheck = checkYamlSingleQuotedScalar(lexeme, limits.maxScalarBytes, file);
            if (!sqCheck.ok) {
              return { ok: false, result: sqCheck.result };
            }
            if (!chargeCompositionOps(sqCheck.decodedBytes)) {
              return {
                ok: false,
                result: fail(
                  "PARSE_YAML_COMPLEXITY_LIMIT",
                  file,
                  "YAML document structural complexity exceeds limit"
                )
              };
            }
          }
        }
      }
      for (const cstToken of parser.next(lexeme)) {
        const tokErr = processCstToken(cstToken);
        if (tokErr !== null) {
          return { ok: false, result: tokErr };
        }
      }
      let containerDepth = 0;
      for (const frame of parser.stack) {
        if (isYamlContainerToken(frame)) {
          containerDepth += 1;
        }
      }
      if (containerDepth > limits.maxDepth) {
        return {
          ok: false,
          result: fail(
            "PARSE_DEPTH_EXCEEDED",
            file,
            `YAML nesting depth exceeds limit of ${limits.maxDepth}`
          )
        };
      }
      const stackLen = parser.stack.length;
      for (let s = Math.max(0, stackLen - 2); s < stackLen; s += 1) {
        const frame = parser.stack[s];
        if (frame !== void 0 && isYamlContainerToken(frame)) {
          const items = frame.items;
          const curLen = items.length;
          let state = seenCollectionState.get(frame);
          if (state === void 0) {
            state = {
              rawLen: 0,
              lastItem: void 0,
              lastWasSemantic: false,
              lastStartCheckedLen: 0
            };
            seenCollectionState.set(frame, state);
          }
          if (curLen > state.rawLen) {
            liveRawItems += curLen - state.rawLen;
            if (state.rawLen > 0 && !state.lastWasSemantic) {
              const prevItem = items[state.rawLen - 1];
              const prevStartFrom = prevItem === state.lastItem ? state.lastStartCheckedLen : 0;
              if (prevItem !== void 0 && isSemanticCollectionItem(frame.type, prevItem, prevStartFrom)) {
                liveSemanticItems += 1;
              }
            }
            for (let i = state.rawLen; i < curLen; i += 1) {
              const newItem = items[i];
              const isSem = newItem !== void 0 && isSemanticCollectionItem(frame.type, newItem);
              if (isSem) {
                liveSemanticItems += 1;
              }
              if (i === curLen - 1) {
                state.lastItem = newItem;
                state.lastWasSemantic = isSem;
                state.lastStartCheckedLen = isSem || newItem === void 0 ? 0 : getItemStartLen(newItem);
              }
            }
            state.rawLen = curLen;
          } else if (curLen < state.rawLen) {
            state.rawLen = curLen;
            const lastItem = curLen > 0 ? items[curLen - 1] : void 0;
            state.lastItem = lastItem;
            state.lastWasSemantic = lastItem !== void 0;
            state.lastStartCheckedLen = 0;
          } else if (curLen > 0 && !state.lastWasSemantic) {
            const lastItem = items[curLen - 1];
            const startFrom = lastItem === state.lastItem ? state.lastStartCheckedLen : 0;
            if (lastItem !== void 0 && isSemanticCollectionItem(frame.type, lastItem, startFrom)) {
              liveSemanticItems += 1;
              state.lastWasSemantic = true;
              state.lastStartCheckedLen = 0;
            } else {
              state.lastItem = lastItem;
              state.lastStartCheckedLen = lastItem !== void 0 ? getItemStartLen(lastItem) : 0;
            }
          }
          if (liveSemanticItems > liveSemanticLimit) {
            return {
              ok: false,
              result: fail(
                "LIMIT_ENTRIES_EXCEEDED",
                file,
                `YAML entry count exceeds limit of ${limits.maxEntries}`
              )
            };
          }
          if (liveRawItems > liveRawLimit) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit"
              )
            };
          }
        }
      }
      const curTop = parser.stack[parser.stack.length - 1];
      if (curTop !== void 0 && (curTop.type === "double-quoted-scalar" || curTop.type === "single-quoted-scalar" || curTop.type === "block-scalar" || curTop.type === "scalar")) {
        if (curTop === activeScalarToken) {
          activeScalarLexemes += 1;
          if (activeScalarLexemes > MAX_SCALAR_LEXEMES) {
            return {
              ok: false,
              result: fail(
                "LIMIT_SCALAR_TOO_LARGE",
                file,
                `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
              )
            };
          }
        } else {
          activeScalarToken = curTop;
          activeScalarLexemes = 1;
        }
      } else {
        activeScalarToken = null;
        activeScalarLexemes = 0;
      }
    }
    for (const cstToken of parser.end()) {
      const tokErr = processCstToken(cstToken);
      if (tokErr !== null) {
        return { ok: false, result: tokErr };
      }
    }
  } catch {
    return {
      ok: false,
      result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
    };
  }
  if (hasPendingDirectives) {
    return {
      ok: false,
      result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
    };
  }
  const composer = new import_yaml.Composer({
    schema: "core",
    strict: true,
    uniqueKeys: false,
    merge: false,
    customTags: [],
    resolveKnownTags: false,
    logLevel: "error",
    prettyErrors: false
  });
  let firstAbort = null;
  composer.onError = (_source, code, _message, warning) => {
    if (firstAbort === null) {
      if (code === "MULTIPLE_DOCS") {
        firstAbort = fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed");
      } else if (code === "RESOURCE_EXHAUSTION") {
        firstAbort = fail(
          "PARSE_DEPTH_EXCEEDED",
          file,
          `YAML nesting depth exceeds limit of ${limits.maxDepth}`
        );
      } else if (warning === true && code === "TAG_RESOLVE_FAILED") {
        firstAbort = fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
      } else {
        firstAbort = fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
    }
    throw YAML_ABORT_SENTINEL;
  };
  try {
    let doc = null;
    for (const composedDoc of composer.compose(cstTokens, true, text.length)) {
      if (doc !== null) {
        return {
          ok: false,
          result: fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed")
        };
      }
      doc = composedDoc;
    }
    cstTokens.length = 0;
    if (doc === null) {
      return {
        ok: false,
        result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
      };
    }
    return { ok: true, doc, dynamicHeapBytes };
  } catch (err) {
    if (err === YAML_ABORT_SENTINEL && firstAbort !== null) {
      return { ok: false, result: firstAbort };
    }
    return {
      ok: false,
      result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax")
    };
  }
}
__name(parseYamlStreamBounded, "parseYamlStreamBounded");
function validateYamlAst(root, limits, file, initialDynamicHeapBytes, dynamicHeapBudgetBytes) {
  const stack = [{ node: root, depth: 0 }];
  let entries = 0;
  let dynamicHeapBytes = initialDynamicHeapBytes;
  while (stack.length > 0) {
    const item = stack.pop();
    if (item === void 0) {
      break;
    }
    const { node, depth } = item;
    if ((0, import_yaml.isAlias)(node)) {
      return fail("PARSE_YAML_ALIAS_DISALLOWED", file, "YAML aliases are not allowed");
    }
    if (typeof node === "object" && node !== null && "tag" in node && !isAllowedCoreTag(node.tag)) {
      return fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
    }
    if ((0, import_yaml.isScalar)(node)) {
      const value = node.value;
      if (typeof value === "string") {
        if (!checkScalarBytes(value, limits.maxScalarBytes).ok) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
          );
        }
        continue;
      }
      if (typeof value === "number") {
        if (typeof node.source === "string" && !checkScalarBytes(node.source, limits.maxScalarBytes).ok) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
          );
        }
        if (!Number.isFinite(value)) {
          return fail("PARSE_YAML_INVALID_VALUE", file, "Invalid YAML value");
        }
        continue;
      }
      if (typeof value === "boolean" || value === null) {
        if (typeof node.source === "string" && !checkScalarBytes(node.source, limits.maxScalarBytes).ok) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
          );
        }
        continue;
      }
      return fail("PARSE_YAML_INVALID_VALUE", file, "Invalid YAML value");
    }
    if ((0, import_yaml.isMap)(node)) {
      const nextDepth = depth + 1;
      if (nextDepth > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `YAML nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      const seenKeys = /* @__PURE__ */ new Set();
      for (const pair of node.items) {
        entries += 1;
        if (entries > limits.maxEntries) {
          return fail("LIMIT_ENTRIES_EXCEEDED", file, `YAML entry count exceeds limit of ${limits.maxEntries}`);
        }
        const keyNode = pair.key;
        if ((0, import_yaml.isAlias)(keyNode)) {
          return fail("PARSE_YAML_ALIAS_DISALLOWED", file, "YAML aliases are not allowed");
        }
        if (keyNode === null || keyNode === void 0 || !(0, import_yaml.isScalar)(keyNode)) {
          return fail("PARSE_YAML_NON_STRING_KEY", file, "YAML mapping keys must be strings");
        }
        if (!isAllowedCoreTag(keyNode.tag)) {
          return fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
        }
        if (typeof keyNode.value !== "string") {
          return fail("PARSE_YAML_NON_STRING_KEY", file, "YAML mapping keys must be strings");
        }
        if (!checkScalarBytes(keyNode.value, limits.maxScalarBytes).ok) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`
          );
        }
        dynamicHeapBytes += keyNode.value.length * 2;
        if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
          return fail(
            "PARSE_YAML_COMPLEXITY_LIMIT",
            file,
            "YAML document structural complexity exceeds limit"
          );
        }
        if (seenKeys.has(keyNode.value)) {
          return fail("PARSE_DUPLICATE_KEY", file, "Duplicate YAML mapping key");
        }
        seenKeys.add(keyNode.value);
        if (pair.value !== null && pair.value !== void 0) {
          stack.push({ node: pair.value, depth: nextDepth });
        }
      }
      continue;
    }
    if ((0, import_yaml.isSeq)(node)) {
      const nextDepth = depth + 1;
      if (nextDepth > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `YAML nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      for (const element of node.items) {
        entries += 1;
        if (entries > limits.maxEntries) {
          return fail("LIMIT_ENTRIES_EXCEEDED", file, `YAML entry count exceeds limit of ${limits.maxEntries}`);
        }
        if (element !== null && element !== void 0) {
          stack.push({ node: element, depth: nextDepth });
        }
      }
      continue;
    }
    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }
  return null;
}
__name(validateYamlAst, "validateYamlAst");
function parseSafeYaml(text, file, options) {
  const resolved = resolveLimits(options, file);
  if (!resolved.ok) {
    return resolved.result;
  }
  const { limits } = resolved;
  const sizeCheck = checkFileSize(Buffer.byteLength(text, "utf8"), limits.maxFileBytes);
  if (!sizeCheck.ok) {
    return fail(sizeCheck.code, file, `File size exceeds limit of ${limits.maxFileBytes} bytes`);
  }
  if (Boolean(process.env["LOG_TOKENS"]) || Boolean(process.env["LOG_STREAM"])) {
    return fail(
      "PARSE_YAML_UNSAFE_ENV",
      file,
      "Unsafe YAML debug logging environment variables are set"
    );
  }
  const charErr = validateYamlSourceChars(text, file);
  if (charErr !== null) {
    return charErr;
  }
  const dynamicHeapBudgetBytes = Math.max(
    MIN_DYNAMIC_HEAP_ALLOWANCE_BYTES,
    MAX_COMBINED_HEAP_BYTES - text.length * 2
  );
  const parsed = parseYamlStreamBounded(text, limits, file, dynamicHeapBudgetBytes);
  if (!parsed.ok) {
    return parsed.result;
  }
  let doc = parsed.doc;
  if (doc.errors.length > 0) {
    if (doc.errors.some((e) => e.code === "MULTIPLE_DOCS")) {
      return fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed");
    }
    if (doc.errors.some((e) => e.code === "RESOURCE_EXHAUSTION")) {
      return fail("PARSE_DEPTH_EXCEEDED", file, `YAML nesting depth exceeds limit of ${limits.maxDepth}`);
    }
    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }
  if (doc.warnings.length > 0) {
    if (doc.warnings.some((w) => w.code === "TAG_RESOLVE_FAILED")) {
      return fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
    }
    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }
  if (doc.contents === null || doc.contents === void 0) {
    return { ok: true, value: null };
  }
  const astErr = validateYamlAst(
    doc.contents,
    limits,
    file,
    parsed.dynamicHeapBytes,
    dynamicHeapBudgetBytes
  );
  if (astErr !== null) {
    return astErr;
  }
  let raw;
  try {
    raw = doc.toJS({ maxAliasCount: 0, mapAsMap: true });
  } catch {
    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }
  doc = null;
  return toNullProtoValue(raw, true, file);
}
__name(parseSafeYaml, "parseSafeYaml");

// src/core/model.ts
function evidencePresent(value) {
  return Object.freeze({ status: "present", value });
}
__name(evidencePresent, "evidencePresent");
function evidenceAbsent() {
  return Object.freeze({ status: "absent" });
}
__name(evidenceAbsent, "evidenceAbsent");
function evidenceUnsupported(reason) {
  return reason === void 0 ? Object.freeze({ status: "unsupported" }) : Object.freeze({ status: "unsupported", reason });
}
__name(evidenceUnsupported, "evidenceUnsupported");
function evidenceUnknown(reason, code) {
  return code === void 0 ? Object.freeze({ status: "unknown", reason }) : Object.freeze({ status: "unknown", reason, code });
}
__name(evidenceUnknown, "evidenceUnknown");
var SEVERITY_RANK = Object.freeze({
  critical: 0,
  high: 1,
  medium: 2,
  info: 3
});
var DIAGNOSTIC_LEVEL_RANK = Object.freeze({
  error: 0,
  info: 1
});

// src/adapters/npm.ts
var CONTROL_OR_WHITESPACE_RE = /[\x00-\x20\x7f]/;
var CONTROL_CHAR_RE2 = /[\x00-\x1f\x7f]/;
var DRIVE_PREFIX_RE = /^[A-Za-z]:/;
var BARE_DRIVE_LOCAL_RE = /^[A-Za-z]:(?!\/\/)/;
var FILE_SCHEME_RE = /^file:/i;
var NETWORK_OR_GIT_SCHEME_RE = /^(?:https?|git|git\+https?|git\+http|git\+ssh|ssh):\/\//i;
var GIT_SCHEMES2 = /* @__PURE__ */ new Set([
  "git",
  "git+https",
  "git+http",
  "git+ssh",
  "ssh"
]);
var DEP_SOURCE_FIELDS = [
  "resolved",
  "integrity",
  "link",
  "inBundle",
  "patched"
];
var UNSUPPORTED_TOP_LEVEL_REASON = "npm lockfile v3 does not contain top-level overrides or patchedDependencies";
var UNSUPPORTED_PREPARE_REASON = "npm lockfile v3 does not record prepare separately";
var UNSUPPORTED_HAS_BIN_REASON = "npm lockfile v3 records bin map instead of hasBin";
function structuralDeepEqual(a, b) {
  if (a === b) return true;
  if (a === void 0 || b === void 0) return false;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) {
    return false;
  }
  const stack = [
    [a, b]
  ];
  while (stack.length > 0) {
    const pair = stack.pop();
    const left = pair[0];
    const right = pair[1];
    if (left === right) continue;
    if (left === void 0 || right === void 0) return false;
    if (typeof left !== "object" || left === null || typeof right !== "object" || right === null) {
      return false;
    }
    const leftIsArr = Array.isArray(left);
    const rightIsArr = Array.isArray(right);
    if (leftIsArr !== rightIsArr) return false;
    if (leftIsArr && rightIsArr) {
      if (left.length !== right.length) return false;
      for (let i = 0; i < left.length; i += 1) {
        stack.push([left[i], right[i]]);
      }
      continue;
    }
    if (!isSafeObject(left) || !isSafeObject(right)) return false;
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    for (const key of leftKeys) {
      if (!Object.hasOwn(right, key)) return false;
      stack.push([left[key], right[key]]);
    }
  }
  return true;
}
__name(structuralDeepEqual, "structuralDeepEqual");
function compareDiagnostics(a, b) {
  return DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] || compareCodePoint(a.code, b.code) || compareCodePoint(a.file ?? "", b.file ?? "") || compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") || compareCodePoint(a.message, b.message);
}
__name(compareDiagnostics, "compareDiagnostics");
function emptyDelta(file, changeKind, diagnostics) {
  diagnostics.sort(compareDiagnostics);
  return {
    file,
    format: "npm-v3",
    changeKind,
    changedPairs: [],
    added: [],
    removed: [],
    unchangedCount: 0,
    snapshotChangedPairs: [],
    snapshotAdded: [],
    snapshotRemoved: [],
    snapshotUnchangedCount: 0,
    overridesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    overridesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    diagnostics
  };
}
__name(emptyDelta, "emptyDelta");
function extractLockfileDir(file) {
  const idx = file.lastIndexOf("/");
  return idx === -1 ? "" : file.slice(0, idx);
}
__name(extractLockfileDir, "extractLockfileDir");
function hasNodeModulesSegment(locator) {
  return locator.split("/").some((seg) => seg === "node_modules");
}
__name(hasNodeModulesSegment, "hasNodeModulesSegment");
function isCleanRelativePosixPath(locator) {
  if (locator.length === 0 || !checkScalarBytes(locator, MAX_SCALAR_BYTES).ok || locator.startsWith("/") || locator.endsWith("/") || locator.includes("\\") || CONTROL_CHAR_RE2.test(locator) || DRIVE_PREFIX_RE.test(locator)) {
    return false;
  }
  for (const seg of locator.split("/")) {
    if (seg.length === 0 || seg === "." || seg === "..") return false;
  }
  return true;
}
__name(isCleanRelativePosixPath, "isCleanRelativePosixPath");
function hasDepSourceField(obj) {
  for (const field of DEP_SOURCE_FIELDS) {
    if (Object.hasOwn(obj, field)) return true;
  }
  return false;
}
__name(hasDepSourceField, "hasDepSourceField");
function isValidNameSegment(seg) {
  if (seg.length === 0 || seg === "." || seg === "..") return false;
  if (seg.includes("/") || seg.includes("\\") || CONTROL_OR_WHITESPACE_RE.test(seg)) {
    return false;
  }
  return true;
}
__name(isValidNameSegment, "isValidNameSegment");
function isValidNpmPackageName(value) {
  if (value.length === 0 || value !== value.trim()) return false;
  if (!checkScalarBytes(value, MAX_SCALAR_BYTES).ok) return false;
  if (CONTROL_OR_WHITESPACE_RE.test(value) || value.includes("\\")) return false;
  if (value.startsWith("@")) {
    const slashIdx = value.indexOf("/");
    if (slashIdx <= 1) return false;
    if (value.indexOf("/", slashIdx + 1) !== -1) return false;
    const scope = value.slice(1, slashIdx);
    const pkg = value.slice(slashIdx + 1);
    return !scope.startsWith("@") && !pkg.startsWith("@") && isValidNameSegment(scope) && isValidNameSegment(pkg);
  }
  if (value.includes("/")) return false;
  return isValidNameSegment(value);
}
__name(isValidNpmPackageName, "isValidNpmPackageName");
function deriveNpmPackageName(locator) {
  if (!isCleanRelativePosixPath(locator)) {
    return null;
  }
  const segs = locator.split("/");
  const firstNm = segs.indexOf("node_modules");
  if (firstNm === -1) {
    return null;
  }
  let i = firstNm;
  let lastPkgName = null;
  while (i < segs.length) {
    if (segs[i] !== "node_modules") {
      return null;
    }
    i += 1;
    if (i >= segs.length) {
      return null;
    }
    const seg = segs[i];
    if (seg.startsWith("@")) {
      if (i + 1 >= segs.length) {
        return null;
      }
      const pkgSeg = segs[i + 1];
      if (pkgSeg === "node_modules") {
        return null;
      }
      const candidate = `${seg}/${pkgSeg}`;
      if (!isValidNpmPackageName(candidate)) {
        return null;
      }
      lastPkgName = candidate;
      i += 2;
    } else {
      if (seg === "node_modules" || !isValidNpmPackageName(seg)) {
        return null;
      }
      lastPkgName = seg;
      i += 1;
    }
  }
  return lastPkgName;
}
__name(deriveNpmPackageName, "deriveNpmPackageName");
function isBareLocalPath(value) {
  return value.startsWith("/") || value.startsWith("\\") || value.startsWith("./") || value.startsWith("../") || value.startsWith(".\\") || value.startsWith("..\\") || BARE_DRIVE_LOCAL_RE.test(value);
}
__name(isBareLocalPath, "isBareLocalPath");
function pushError(diagnostics, code, file, entryKey, message) {
  diagnostics.push({ level: "error", code, file, entryKey, message });
}
__name(pushError, "pushError");
function parseOptionalBooleanField(raw, field, file, locator, diagnostics) {
  if (!Object.hasOwn(raw, field)) return evidenceAbsent();
  const value = raw[field];
  if (typeof value === "boolean") return evidencePresent(value);
  pushError(diagnostics, "NPM_INVALID_FIELD", file, locator, `Invalid boolean field "${field}"`);
  return evidenceUnknown(`Invalid boolean field "${field}"`, "NPM_INVALID_FIELD");
}
__name(parseOptionalBooleanField, "parseOptionalBooleanField");
function parseNpmLayerA(text, file, options, diagnostics) {
  const parsed = parseSafeJson(text, file, options);
  if (!parsed.ok) {
    diagnostics.push(parsed.diagnostic);
    return null;
  }
  const root = parsed.value;
  if (!isSafeObject(root)) {
    pushError(diagnostics, "NPM_INVALID_DOCUMENT", file, null, "npm lockfile root must be an object");
    return null;
  }
  if (!Object.hasOwn(root, "lockfileVersion") || root["lockfileVersion"] !== 3) {
    pushError(
      diagnostics,
      "NPM_UNSUPPORTED_LOCKFILE_VERSION",
      file,
      null,
      "Unsupported npm lockfileVersion; only v3 is supported"
    );
    return null;
  }
  if (!Object.hasOwn(root, "packages") || !isSafeObject(root["packages"])) {
    pushError(
      diagnostics,
      "NPM_INVALID_PACKAGES_MAP",
      file,
      null,
      "npm lockfile packages must be an object map"
    );
    return null;
  }
  return root["packages"];
}
__name(parseNpmLayerA, "parseNpmLayerA");
function makeUnknownNpmEntry(locator, derivedName) {
  const unknownReason = "Invalid npm package entry";
  return {
    locator,
    effectiveName: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    explicitName: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    derivedName,
    version: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    sourceKind: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    resolvedUrl: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    localPath: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    integrity: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    hasInstallScript: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    prepare: evidenceUnsupported(UNSUPPORTED_PREPARE_REASON),
    bin: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    hasBin: evidenceUnsupported(UNSUPPORTED_HAS_BIN_REASON),
    inBundle: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    patched: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    isLink: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    gitHosted: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY")
  };
}
__name(makeUnknownNpmEntry, "makeUnknownNpmEntry");
function normalizeNpmEntry(locator, raw, lockfileDir, file, diagnostics) {
  const derivedRaw = deriveNpmPackageName(locator);
  let derivedName;
  if (derivedRaw === null) {
    pushError(diagnostics, "NPM_INVALID_LOCATOR", file, locator, "Invalid package locator");
    derivedName = evidenceUnknown("Invalid package locator", "NPM_INVALID_LOCATOR");
  } else {
    derivedName = evidencePresent(derivedRaw);
  }
  if (!isSafeObject(raw)) {
    pushError(diagnostics, "NPM_INVALID_ENTRY", file, locator, "Package entry must be an object");
    return makeUnknownNpmEntry(locator, derivedName);
  }
  let explicitName;
  if (!Object.hasOwn(raw, "name")) {
    explicitName = evidenceAbsent();
  } else {
    const rawName = raw["name"];
    if (typeof rawName === "string" && isValidNpmPackageName(rawName)) {
      explicitName = evidencePresent(rawName);
    } else {
      pushError(diagnostics, "NPM_INVALID_FIELD", file, locator, "Invalid package name field");
      explicitName = evidenceUnknown("Invalid package name field", "NPM_INVALID_FIELD");
    }
  }
  const effectiveName = explicitName.status === "absent" ? derivedName : explicitName;
  let version;
  if (!Object.hasOwn(raw, "version")) {
    version = evidenceAbsent();
  } else {
    const rawVersion = raw["version"];
    if (typeof rawVersion === "string" && rawVersion.length > 0 && !CONTROL_CHAR_RE2.test(rawVersion) && checkScalarBytes(rawVersion, MAX_SCALAR_BYTES).ok) {
      version = evidencePresent(rawVersion);
    } else {
      pushError(diagnostics, "NPM_INVALID_FIELD", file, locator, "Invalid package version field");
      version = evidenceUnknown("Invalid package version field", "NPM_INVALID_FIELD");
    }
  }
  const isLink = parseOptionalBooleanField(raw, "link", file, locator, diagnostics);
  const inBundle = parseOptionalBooleanField(raw, "inBundle", file, locator, diagnostics);
  const patched = parseOptionalBooleanField(raw, "patched", file, locator, diagnostics);
  const hasInstallScript = parseOptionalBooleanField(
    raw,
    "hasInstallScript",
    file,
    locator,
    diagnostics
  );
  let bin;
  if (!Object.hasOwn(raw, "bin")) {
    bin = evidenceAbsent();
  } else {
    const rawBin = raw["bin"];
    if (typeof rawBin === "string" && effectiveName.status !== "present") {
      pushError(
        diagnostics,
        "NPM_INVALID_BIN",
        file,
        locator,
        "Cannot canonicalize string bin without valid package name"
      );
      bin = evidenceUnknown(
        "Cannot canonicalize string bin without valid package name",
        "NPM_INVALID_BIN"
      );
    } else {
      const binRes = canonicalizeBin(
        rawBin,
        effectiveName.status === "present" ? effectiveName.value : ""
      );
      if (binRes.ok) {
        bin = evidencePresent(binRes.value);
      } else {
        pushError(diagnostics, binRes.code, file, locator, "Invalid package bin field");
        bin = evidenceUnknown("Invalid package bin field", binRes.code);
      }
    }
  }
  let integrity;
  if (!Object.hasOwn(raw, "integrity")) {
    integrity = evidenceAbsent();
  } else {
    const rawIntegrity = raw["integrity"];
    if (typeof rawIntegrity === "string") {
      const sriRes = canonicalizeSriSet(rawIntegrity);
      if (sriRes.ok) {
        integrity = evidencePresent(sriRes.value);
      } else {
        pushError(diagnostics, sriRes.code, file, locator, "Invalid package integrity field");
        integrity = evidenceUnknown("Invalid package integrity field", sriRes.code);
      }
    } else {
      pushError(diagnostics, "NPM_INVALID_INTEGRITY", file, locator, "Invalid integrity field type");
      integrity = evidenceUnknown("Invalid integrity field type", "NPM_INVALID_INTEGRITY");
    }
  }
  let sourceKind;
  let resolvedUrl;
  let localPath;
  let gitHosted;
  const hasResolved = Object.hasOwn(raw, "resolved");
  const rawResolved = hasResolved ? raw["resolved"] : void 0;
  const classifyLocal = /* @__PURE__ */ __name((value) => {
    const cls = canonicalizeLocalPath(value, lockfileDir);
    if (cls.kind === "within_repo" || cls.kind === "unsafe_escape") {
      sourceKind = evidencePresent("directory");
      localPath = evidencePresent(cls);
      resolvedUrl = evidenceAbsent();
      gitHosted = evidencePresent(false);
    } else {
      const code = cls.code ?? "NPM_INVALID_LOCAL_PATH";
      pushError(diagnostics, code, file, locator, "Invalid local resolved path");
      sourceKind = evidenceUnknown("Invalid local resolved path", code);
      localPath = evidenceUnknown("Invalid local resolved path", code);
      resolvedUrl = evidenceAbsent();
      gitHosted = evidencePresent(false);
    }
  }, "classifyLocal");
  if (isLink.status === "unknown") {
    sourceKind = evidenceUnknown("Cannot classify resolved source with invalid link flag", "NPM_INVALID_FIELD");
    resolvedUrl = evidenceUnknown("Cannot classify resolved source with invalid link flag", "NPM_INVALID_FIELD");
    localPath = evidenceAbsent();
    gitHosted = evidenceUnknown("Cannot classify resolved source with invalid link flag", "NPM_INVALID_FIELD");
  } else if (!hasResolved) {
    if (isLink.status === "present" && isLink.value) {
      pushError(diagnostics, "NPM_INVALID_LINK", file, locator, "Linked entry missing resolved path");
      sourceKind = evidenceUnknown("Linked entry missing resolved path", "NPM_INVALID_LINK");
      localPath = evidenceUnknown("Linked entry missing resolved path", "NPM_INVALID_LINK");
      resolvedUrl = evidenceAbsent();
      gitHosted = evidencePresent(false);
    } else {
      sourceKind = evidenceAbsent();
      resolvedUrl = evidenceAbsent();
      localPath = evidenceAbsent();
      gitHosted = evidenceAbsent();
    }
  } else if (typeof rawResolved !== "string" || rawResolved.length === 0) {
    pushError(diagnostics, "NPM_INVALID_RESOLVED", file, locator, "Invalid resolved field");
    sourceKind = evidenceUnknown("Invalid resolved field", "NPM_INVALID_RESOLVED");
    resolvedUrl = evidenceUnknown("Invalid resolved field", "NPM_INVALID_RESOLVED");
    localPath = evidenceAbsent();
    gitHosted = evidenceUnknown("Invalid resolved field", "NPM_INVALID_RESOLVED");
  } else if (isLink.status === "present" && isLink.value) {
    if (NETWORK_OR_GIT_SCHEME_RE.test(rawResolved)) {
      pushError(
        diagnostics,
        "NPM_INVALID_LINK",
        file,
        locator,
        "Linked entry must not use a network or git URL"
      );
      sourceKind = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
      localPath = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
      resolvedUrl = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
      gitHosted = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
    } else {
      classifyLocal(rawResolved);
    }
  } else if (FILE_SCHEME_RE.test(rawResolved) || isBareLocalPath(rawResolved)) {
    classifyLocal(rawResolved);
  } else {
    const urlRes = canonicalizeUrl(rawResolved);
    if (!urlRes.ok) {
      pushError(diagnostics, urlRes.code, file, locator, "Invalid resolved URL");
      sourceKind = evidenceUnknown("Invalid resolved URL", urlRes.code);
      resolvedUrl = evidenceUnknown("Invalid resolved URL", urlRes.code);
      localPath = evidenceAbsent();
      gitHosted = evidenceUnknown("Invalid resolved URL", urlRes.code);
    } else {
      const u = urlRes.value;
      resolvedUrl = evidencePresent(u);
      localPath = evidenceAbsent();
      gitHosted = evidencePresent(u.isGitHosted);
      if (GIT_SCHEMES2.has(u.scheme)) {
        sourceKind = evidencePresent("git");
      } else if (u.isStandardRegistryTarball) {
        sourceKind = evidencePresent("registry");
      } else {
        sourceKind = evidencePresent("tarball");
      }
    }
  }
  return {
    locator,
    effectiveName,
    explicitName,
    derivedName,
    version,
    sourceKind,
    resolvedUrl,
    localPath,
    integrity,
    hasInstallScript,
    prepare: evidenceUnsupported(UNSUPPORTED_PREPARE_REASON),
    bin,
    hasBin: evidenceUnsupported(UNSUPPORTED_HAS_BIN_REASON),
    inBundle,
    patched,
    isLink,
    gitHosted
  };
}
__name(normalizeNpmEntry, "normalizeNpmEntry");
function isWorkspaceManifestSide(value) {
  return value === void 0 || isSafeObject(value) && !hasDepSourceField(value);
}
__name(isWorkspaceManifestSide, "isWorkspaceManifestSide");
function normalizeNpmPair(file, baseText, headText, options) {
  const changeKind = baseText === null ? "baseline" : "diff";
  const diagnostics = [];
  if (headText === null) {
    pushError(
      diagnostics,
      "NPM_MISSING_HEAD",
      file,
      null,
      "Head lockfile content is required; deleted lockfiles must be skipped before normalization"
    );
    return emptyDelta(file, changeKind, diagnostics);
  }
  let basePackages = null;
  if (baseText !== null) {
    basePackages = parseNpmLayerA(baseText, file, options, diagnostics);
  }
  const headPackages = parseNpmLayerA(headText, file, options, diagnostics);
  if (baseText !== null && basePackages === null || headPackages === null) {
    return emptyDelta(file, changeKind, diagnostics);
  }
  const keySet = /* @__PURE__ */ new Set();
  if (basePackages !== null) {
    for (const key of Object.keys(basePackages)) keySet.add(key);
  }
  for (const key of Object.keys(headPackages)) keySet.add(key);
  const sortedKeys = [...keySet].sort(compareCodePoint);
  const lockfileDir = extractLockfileDir(file);
  const changedPairs = [];
  const added = [];
  const removed = [];
  let unchangedCount = 0;
  for (const locator of sortedKeys) {
    const inBase = basePackages !== null && Object.hasOwn(basePackages, locator);
    const inHead = Object.hasOwn(headPackages, locator);
    const rawBase = inBase ? basePackages[locator] : void 0;
    const rawHead = inHead ? headPackages[locator] : void 0;
    if (inBase && inHead && structuralDeepEqual(rawBase, rawHead)) {
      if (locator !== "" && hasNodeModulesSegment(locator)) {
        unchangedCount += 1;
      }
      continue;
    }
    if (locator === "") {
      if (inBase && !isSafeObject(rawBase)) {
        pushError(diagnostics, "NPM_INVALID_ENTRY", file, locator, "Root package entry must be an object");
      }
      if (inHead && !isSafeObject(rawHead)) {
        pushError(diagnostics, "NPM_INVALID_ENTRY", file, locator, "Root package entry must be an object");
      }
      continue;
    }
    if (!hasNodeModulesSegment(locator) && isCleanRelativePosixPath(locator) && isWorkspaceManifestSide(rawBase) && isWorkspaceManifestSide(rawHead)) {
      continue;
    }
    if (inBase && inHead) {
      const baseEntry = normalizeNpmEntry(locator, rawBase, lockfileDir, file, diagnostics);
      const headEntry = normalizeNpmEntry(locator, rawHead, lockfileDir, file, diagnostics);
      changedPairs.push({ key: locator, base: baseEntry, head: headEntry });
    } else if (inHead) {
      added.push(normalizeNpmEntry(locator, rawHead, lockfileDir, file, diagnostics));
    } else if (inBase) {
      removed.push(normalizeNpmEntry(locator, rawBase, lockfileDir, file, diagnostics));
    }
  }
  diagnostics.sort(compareDiagnostics);
  return {
    file,
    format: "npm-v3",
    changeKind,
    changedPairs,
    added,
    removed,
    unchangedCount,
    snapshotChangedPairs: [],
    snapshotAdded: [],
    snapshotRemoved: [],
    snapshotUnchangedCount: 0,
    overridesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    overridesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    diagnostics
  };
}
__name(normalizeNpmPair, "normalizeNpmPair");

// src/adapters/pnpm.ts
var CONTROL_OR_WHITESPACE_RE2 = /[\x00-\x20\x7f]/;
var CONTROL_CHAR_RE3 = /[\x00-\x1f\x7f]/;
var WHITESPACE_OR_CONTROL_RE = /[\x00-\x20\x7f\s]/;
var SEMVER_LIKE_VERSION_RE = /^[0-9][A-Za-z0-9._+-]*$/;
var HOST_LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
var ASCII_LETTER_RE = /[A-Za-z]/;
var PATCH_HASH_RE = /^[A-Za-z0-9._+=-]+$/;
var GIT_COMMIT_SHA_RE = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
var ZERO_OID_RE2 = /^0+$/;
var DRIVE_PREFIX_RE2 = /^[A-Za-z]:/;
var VALID_RESOLUTION_TYPES = /* @__PURE__ */ new Set([
  "registry",
  "tarball",
  "git",
  "directory",
  "binary"
]);
var VALID_BINARY_ARCHIVES = /* @__PURE__ */ new Set(["tarball", "zip", "file"]);
var UNSUPPORTED_INSTALL_SCRIPT_REASON = "pnpm-lock.yaml v9.0 does not record registry install scripts offline";
var UNSUPPORTED_BIN_MAP_REASON = "pnpm-lock.yaml v9.0 records hasBin boolean instead of bin map";
var UNSUPPORTED_IN_BUNDLE_REASON = "pnpm-lock.yaml v9.0 does not record per-package inBundle flag";
var UNSUPPORTED_PATCHED_REASON = "pnpm-lock.yaml v9.0 records patched status in snapshots";
var UNSUPPORTED_IS_LINK_REASON = "pnpm-lock.yaml v9.0 uses DirectoryResolution instead of link flag";
function structuralDeepEqual2(a, b) {
  if (a === b) return true;
  if (a === void 0 || b === void 0) return false;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) {
    return false;
  }
  const stack = [
    [a, b]
  ];
  while (stack.length > 0) {
    const pair = stack.pop();
    const left = pair[0];
    const right = pair[1];
    if (left === right) continue;
    if (left === void 0 || right === void 0) return false;
    if (typeof left !== "object" || left === null || typeof right !== "object" || right === null) {
      return false;
    }
    const leftIsArr = Array.isArray(left);
    const rightIsArr = Array.isArray(right);
    if (leftIsArr !== rightIsArr) return false;
    if (leftIsArr && rightIsArr) {
      if (left.length !== right.length) return false;
      for (let i = 0; i < left.length; i += 1) {
        stack.push([left[i], right[i]]);
      }
      continue;
    }
    if (!isSafeObject(left) || !isSafeObject(right)) return false;
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    for (const key of leftKeys) {
      if (!Object.hasOwn(right, key)) return false;
      stack.push([left[key], right[key]]);
    }
  }
  return true;
}
__name(structuralDeepEqual2, "structuralDeepEqual");
function compareDiagnostics2(a, b) {
  return DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] || compareCodePoint(a.code, b.code) || compareCodePoint(a.file ?? "", b.file ?? "") || compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") || compareCodePoint(a.message, b.message);
}
__name(compareDiagnostics2, "compareDiagnostics");
function pushError2(diagnostics, code, file, entryKey, message) {
  diagnostics.push({ level: "error", code, file, entryKey, message });
}
__name(pushError2, "pushError");
function emptyDelta2(file, changeKind, diagnostics) {
  diagnostics.sort(compareDiagnostics2);
  return {
    file,
    format: "pnpm-v9",
    changeKind,
    changedPairs: [],
    added: [],
    removed: [],
    unchangedCount: 0,
    snapshotChangedPairs: [],
    snapshotAdded: [],
    snapshotRemoved: [],
    snapshotUnchangedCount: 0,
    overridesBase: evidenceAbsent(),
    overridesHead: evidenceAbsent(),
    patchedDependenciesBase: evidenceAbsent(),
    patchedDependenciesHead: evidenceAbsent(),
    diagnostics
  };
}
__name(emptyDelta2, "emptyDelta");
function extractLockfileDir2(file) {
  const idx = file.lastIndexOf("/");
  return idx === -1 ? "" : file.slice(0, idx);
}
__name(extractLockfileDir2, "extractLockfileDir");
function isValidNameSegment2(seg) {
  if (seg.length === 0 || seg === "." || seg === "..") return false;
  if (seg.includes("/") || seg.includes("\\") || CONTROL_OR_WHITESPACE_RE2.test(seg)) {
    return false;
  }
  return true;
}
__name(isValidNameSegment2, "isValidNameSegment");
function isValidNpmPackageName2(value) {
  if (value.length === 0 || value !== value.trim()) return false;
  if (!checkScalarBytes(value, MAX_SCALAR_BYTES).ok) return false;
  if (CONTROL_OR_WHITESPACE_RE2.test(value) || value.includes("\\")) return false;
  if (value.startsWith("@")) {
    const slashIdx = value.indexOf("/");
    if (slashIdx <= 1) return false;
    if (value.indexOf("/", slashIdx + 1) !== -1) return false;
    const scope = value.slice(1, slashIdx);
    const pkg = value.slice(slashIdx + 1);
    return !scope.startsWith("@") && !pkg.startsWith("@") && isValidNameSegment2(scope) && isValidNameSegment2(pkg);
  }
  if (value.includes("/")) return false;
  return isValidNameSegment2(value);
}
__name(isValidNpmPackageName2, "isValidNpmPackageName");
function isValidNonEmptyScalar(value) {
  return typeof value === "string" && value.length > 0 && !CONTROL_CHAR_RE3.test(value) && checkScalarBytes(value, MAX_SCALAR_BYTES).ok;
}
__name(isValidNonEmptyScalar, "isValidNonEmptyScalar");
function isNonBlankTrimmedString(value) {
  return typeof value === "string" && value.length > 0 && value.trim().length > 0 && value === value.trim();
}
__name(isNonBlankTrimmedString, "isNonBlankTrimmedString");
function isValidShorthandHost(host) {
  const labels = host.split(".");
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (label.length === 0 || label.length > 63 || !HOST_LABEL_RE.test(label)) {
      return false;
    }
  }
  return ASCII_LETTER_RE.test(labels[labels.length - 1]);
}
__name(isValidShorthandHost, "isValidShorthandHost");
function isValidPnpmVersionSpec(version, depth) {
  if (depth > MAX_DEPTH || !isValidNonEmptyScalar(version) || WHITESPACE_OR_CONTROL_RE.test(version)) {
    return false;
  }
  if (SEMVER_LIKE_VERSION_RE.test(version)) {
    return true;
  }
  if (version.startsWith("npm:")) {
    return parsePnpmPackageKey(version.slice(4), depth + 1).ok;
  }
  if (version.startsWith("file:") || version.startsWith("link:")) {
    const rest = version.slice(5);
    return rest.length > 0 && !rest.startsWith("@");
  }
  if (version.includes("://")) {
    return canonicalizeUrl(version).ok;
  }
  if (version.includes("/") && !version.startsWith("/") && !version.endsWith("/") && !version.startsWith("@") && !version.includes(":")) {
    const segs = version.split("/");
    return segs.length >= 2 && isValidShorthandHost(segs[0]) && segs.slice(1).every((s) => s.length > 0 && s !== "." && s !== "..");
  }
  return false;
}
__name(isValidPnpmVersionSpec, "isValidPnpmVersionSpec");
function parsePnpmPackageKey(pkgKey, depth = 0) {
  let name;
  let version;
  if (pkgKey.startsWith("@")) {
    const slashIdx = pkgKey.indexOf("/");
    if (slashIdx <= 1) return { ok: false };
    const atIdx = pkgKey.indexOf("@", slashIdx + 1);
    if (atIdx <= slashIdx + 1) return { ok: false };
    name = pkgKey.slice(0, atIdx);
    version = pkgKey.slice(atIdx + 1);
  } else {
    const atIdx = pkgKey.indexOf("@");
    if (atIdx <= 0) return { ok: false };
    name = pkgKey.slice(0, atIdx);
    version = pkgKey.slice(atIdx + 1);
    if (name.includes("/")) return { ok: false };
  }
  if (!isValidNpmPackageName2(name) || !isValidPnpmVersionSpec(version, depth)) {
    return { ok: false };
  }
  return { ok: true, name, version };
}
__name(parsePnpmPackageKey, "parsePnpmPackageKey");
function isValidBinaryPrefix(value) {
  if (!isNonBlankTrimmedString(value)) return false;
  if (!checkScalarBytes(value, MAX_SCALAR_BYTES).ok) return false;
  if (value.startsWith("/") || value.includes("\\") || CONTROL_CHAR_RE3.test(value) || DRIVE_PREFIX_RE2.test(value)) {
    return false;
  }
  for (const seg of value.split("/")) {
    if (seg === "..") return false;
  }
  return true;
}
__name(isValidBinaryPrefix, "isValidBinaryPrefix");
function isValidBinaryBin(rawBin, effectiveName) {
  if (typeof rawBin === "string") {
    return isNonBlankTrimmedString(rawBin) && canonicalizeBin(
      rawBin,
      effectiveName.status === "present" ? effectiveName.value : "binary"
    ).ok;
  }
  if (isSafeObject(rawBin)) {
    const keys = Object.keys(rawBin);
    if (keys.length === 0) return false;
    for (const k of keys) {
      if (!isNonBlankTrimmedString(k) || WHITESPACE_OR_CONTROL_RE.test(k) || !isNonBlankTrimmedString(rawBin[k])) {
        return false;
      }
    }
    return canonicalizeBin(rawBin, "").ok;
  }
  return false;
}
__name(isValidBinaryBin, "isValidBinaryBin");
function parsePnpmSnapshotBaseKey(snapshotKey, depth = 0) {
  if (depth > MAX_DEPTH || !checkScalarBytes(snapshotKey, MAX_SCALAR_BYTES).ok) {
    return null;
  }
  let candidate = snapshotKey;
  while (candidate.endsWith(")")) {
    let parenDepth = 0;
    let openIdx = -1;
    for (let i = candidate.length - 1; i >= 0; i -= 1) {
      const code = candidate.charCodeAt(i);
      if (code === 41) {
        parenDepth += 1;
      } else if (code === 40) {
        parenDepth -= 1;
        if (parenDepth === 0) {
          openIdx = i;
          break;
        }
      }
    }
    if (openIdx <= 0) {
      return null;
    }
    const inner = candidate.slice(openIdx + 1, candidate.length - 1);
    if (inner.length === 0 || WHITESPACE_OR_CONTROL_RE.test(inner) || inner.includes("()")) {
      return null;
    }
    if (inner.startsWith("patch_hash=")) {
      const hashPart = inner.slice("patch_hash=".length);
      if (hashPart.length === 0 || !PATCH_HASH_RE.test(hashPart)) {
        return null;
      }
    } else if (parsePnpmSnapshotBaseKey(inner, depth + 1) === null) {
      return null;
    }
    candidate = candidate.slice(0, openIdx);
  }
  if (candidate.includes("(") || candidate.includes(")")) {
    return null;
  }
  const parsed = parsePnpmPackageKey(candidate, depth);
  return parsed.ok ? candidate : null;
}
__name(parsePnpmSnapshotBaseKey, "parsePnpmSnapshotBaseKey");
function parseOptionalBooleanField2(raw, field, file, entryKey, code, diagnostics) {
  if (!Object.hasOwn(raw, field)) return evidenceAbsent();
  const value = raw[field];
  if (typeof value === "boolean") return evidencePresent(value);
  pushError2(diagnostics, code, file, entryKey, `Invalid boolean field "${field}"`);
  return evidenceUnknown(`Invalid boolean field "${field}"`, code);
}
__name(parseOptionalBooleanField2, "parseOptionalBooleanField");
function emptySafeObject() {
  return /* @__PURE__ */ Object.create(null);
}
__name(emptySafeObject, "emptySafeObject");
function parsePnpmLayerA(text, file, options, diagnostics) {
  const parsed = parseSafeYaml(text, file, options);
  if (!parsed.ok) {
    diagnostics.push(parsed.diagnostic);
    return null;
  }
  const root = parsed.value;
  if (!isSafeObject(root)) {
    pushError2(
      diagnostics,
      "PNPM_INVALID_DOCUMENT",
      file,
      null,
      "pnpm lockfile root must be a mapping object"
    );
    return null;
  }
  const version = Object.hasOwn(root, "lockfileVersion") ? root["lockfileVersion"] : void 0;
  if (version !== "9.0" && version !== 9) {
    pushError2(
      diagnostics,
      "PNPM_UNSUPPORTED_LOCKFILE_VERSION",
      file,
      null,
      "Unsupported pnpm lockfileVersion; only v9.0 is supported"
    );
    return null;
  }
  let packages;
  if (!Object.hasOwn(root, "packages")) {
    packages = emptySafeObject();
  } else if (isSafeObject(root["packages"])) {
    packages = root["packages"];
  } else {
    pushError2(
      diagnostics,
      "PNPM_INVALID_PACKAGES_MAP",
      file,
      null,
      "pnpm lockfile packages must be a mapping object"
    );
    return null;
  }
  let snapshots;
  if (!Object.hasOwn(root, "snapshots")) {
    snapshots = emptySafeObject();
  } else if (isSafeObject(root["snapshots"])) {
    snapshots = root["snapshots"];
  } else {
    pushError2(
      diagnostics,
      "PNPM_INVALID_SNAPSHOTS_MAP",
      file,
      null,
      "pnpm lockfile snapshots must be a mapping object"
    );
    return null;
  }
  const hasOverrides = Object.hasOwn(root, "overrides");
  const hasPatchedDependencies = Object.hasOwn(root, "patchedDependencies");
  return {
    packages,
    snapshots,
    hasOverrides,
    overrides: hasOverrides ? root["overrides"] : void 0,
    hasPatchedDependencies,
    patchedDependencies: hasPatchedDependencies ? root["patchedDependencies"] : void 0
  };
}
__name(parsePnpmLayerA, "parsePnpmLayerA");
function makeUnknownPnpmEntry(locator, derivedName) {
  const reason = "Invalid pnpm package entry";
  return {
    locator,
    effectiveName: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    explicitName: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    derivedName,
    version: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    sourceKind: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    resolvedUrl: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    localPath: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    integrity: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    hasInstallScript: evidenceUnsupported(UNSUPPORTED_INSTALL_SCRIPT_REASON),
    prepare: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    bin: evidenceUnsupported(UNSUPPORTED_BIN_MAP_REASON),
    hasBin: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    inBundle: evidenceUnsupported(UNSUPPORTED_IN_BUNDLE_REASON),
    patched: evidenceUnsupported(UNSUPPORTED_PATCHED_REASON),
    isLink: evidenceUnsupported(UNSUPPORTED_IS_LINK_REASON),
    gitHosted: evidenceUnknown(reason, "PNPM_INVALID_ENTRY")
  };
}
__name(makeUnknownPnpmEntry, "makeUnknownPnpmEntry");
function parseOptionalIntegrity(res, file, locator, diagnostics) {
  if (!Object.hasOwn(res, "integrity")) return evidenceAbsent();
  const rawIntegrity = res["integrity"];
  if (typeof rawIntegrity !== "string") {
    pushError2(diagnostics, "PNPM_INVALID_INTEGRITY", file, locator, "Invalid integrity field type");
    return evidenceUnknown("Invalid integrity field type", "PNPM_INVALID_INTEGRITY");
  }
  const sriRes = canonicalizeSriSet(rawIntegrity);
  if (!sriRes.ok) {
    pushError2(diagnostics, sriRes.code, file, locator, "Invalid package integrity field");
    return evidenceUnknown("Invalid package integrity field", sriRes.code);
  }
  return evidencePresent(sriRes.value);
}
__name(parseOptionalIntegrity, "parseOptionalIntegrity");
function normalizePnpmPackageEntry(locator, raw, lockfileDir, file, diagnostics) {
  const parsedKey = parsePnpmPackageKey(locator);
  let derivedName;
  if (!parsedKey.ok) {
    pushError2(diagnostics, "PNPM_INVALID_PACKAGE_KEY", file, locator, "Invalid pnpm package key");
    derivedName = evidenceUnknown("Invalid pnpm package key", "PNPM_INVALID_PACKAGE_KEY");
  } else {
    derivedName = evidencePresent(parsedKey.name);
  }
  if (!isSafeObject(raw)) {
    pushError2(
      diagnostics,
      "PNPM_INVALID_ENTRY",
      file,
      locator,
      "pnpm package entry must be a mapping object"
    );
    return makeUnknownPnpmEntry(locator, derivedName);
  }
  let explicitName;
  if (!Object.hasOwn(raw, "name")) {
    explicitName = evidenceAbsent();
  } else {
    const rawName = raw["name"];
    if (typeof rawName === "string" && isValidNpmPackageName2(rawName)) {
      explicitName = evidencePresent(rawName);
    } else {
      pushError2(diagnostics, "PNPM_INVALID_FIELD", file, locator, "Invalid package name field");
      explicitName = evidenceUnknown("Invalid package name field", "PNPM_INVALID_FIELD");
    }
  }
  const effectiveName = explicitName.status === "absent" ? derivedName : explicitName;
  let version;
  if (Object.hasOwn(raw, "version")) {
    const rawVersion = raw["version"];
    if (isValidNonEmptyScalar(rawVersion)) {
      version = evidencePresent(rawVersion);
    } else {
      pushError2(diagnostics, "PNPM_INVALID_FIELD", file, locator, "Invalid package version field");
      version = evidenceUnknown("Invalid package version field", "PNPM_INVALID_FIELD");
    }
  } else if (parsedKey.ok) {
    version = evidencePresent(parsedKey.version);
  } else {
    version = evidenceUnknown("Invalid pnpm package version", "PNPM_INVALID_PACKAGE_KEY");
  }
  const prepare = parseOptionalBooleanField2(
    raw,
    "prepare",
    file,
    locator,
    "PNPM_INVALID_FIELD",
    diagnostics
  );
  const hasBin = parseOptionalBooleanField2(
    raw,
    "hasBin",
    file,
    locator,
    "PNPM_INVALID_FIELD",
    diagnostics
  );
  let sourceKind;
  let resolvedUrl;
  let localPath;
  let integrity;
  let gitHosted;
  const failResolution = /* @__PURE__ */ __name((message) => {
    pushError2(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, message);
    sourceKind = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    resolvedUrl = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    localPath = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    integrity = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    gitHosted = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
  }, "failResolution");
  if (!Object.hasOwn(raw, "resolution") || !isSafeObject(raw["resolution"])) {
    failResolution("Invalid or missing pnpm resolution object");
  } else {
    const res = raw["resolution"];
    const hasType = Object.hasOwn(res, "type");
    const rawType = hasType ? res["type"] : void 0;
    const hasTarball = Object.hasOwn(res, "tarball");
    const hasRepo = Object.hasOwn(res, "repo");
    const hasCommit = Object.hasOwn(res, "commit");
    const hasDirectory = Object.hasOwn(res, "directory");
    const hasUrl = Object.hasOwn(res, "url");
    const hasBin2 = Object.hasOwn(res, "bin");
    const hasArchive = Object.hasOwn(res, "archive");
    const hasPrefix = Object.hasOwn(res, "prefix");
    const hasGitHosted = Object.hasOwn(res, "gitHosted");
    const hasIntegrity = Object.hasOwn(res, "integrity");
    if (hasType && (typeof rawType !== "string" || !VALID_RESOLUTION_TYPES.has(rawType))) {
      failResolution("Unsupported or invalid pnpm resolution type");
    } else if (rawType === "binary") {
      if (hasTarball || hasRepo || hasCommit || hasDirectory || hasGitHosted) {
        failResolution("Conflicting pnpm binary resolution fields");
      } else {
        const rawUrl = res["url"];
        const rawIntegrity = res["integrity"];
        const rawArchive = res["archive"];
        const rawBin = res["bin"];
        const urlRes = typeof rawUrl === "string" && rawUrl.length > 0 ? canonicalizeUrl(rawUrl) : null;
        const sriRes = typeof rawIntegrity === "string" && rawIntegrity.length > 0 ? canonicalizeSriSet(rawIntegrity) : null;
        const archiveValid = typeof rawArchive === "string" && VALID_BINARY_ARCHIVES.has(rawArchive);
        const binValid = isValidBinaryBin(rawBin, effectiveName);
        const prefixValid = !hasPrefix || isValidBinaryPrefix(res["prefix"]);
        if (!hasUrl || urlRes === null || !urlRes.ok || urlRes.value.scheme !== "https" && urlRes.value.scheme !== "http" || !hasIntegrity || sriRes === null || !sriRes.ok || !hasArchive || !archiveValid || !hasBin2 || !binValid || !prefixValid) {
          failResolution("Binary resolution requires valid url, integrity, archive, and bin");
        } else {
          sourceKind = evidencePresent("binary");
          resolvedUrl = evidencePresent(urlRes.value);
          localPath = evidenceAbsent();
          integrity = evidencePresent(sriRes.value);
          gitHosted = evidencePresent(false);
        }
      }
    } else if (rawType === "directory" || !hasType && hasDirectory) {
      if (hasTarball || hasRepo || hasCommit || hasUrl || hasBin2 || hasArchive || hasPrefix || hasGitHosted) {
        failResolution("Conflicting pnpm directory resolution fields");
      } else {
        const rawDir = res["directory"];
        integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
        resolvedUrl = evidenceAbsent();
        gitHosted = evidencePresent(false);
        if (typeof rawDir !== "string" || rawDir.length === 0) {
          pushError2(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, "Invalid directory resolution path");
          sourceKind = evidenceUnknown("Invalid directory resolution path", "PNPM_INVALID_RESOLUTION");
          localPath = evidenceUnknown("Invalid directory resolution path", "PNPM_INVALID_RESOLUTION");
        } else {
          const cls = canonicalizeLocalPath(rawDir, lockfileDir);
          if (cls.kind === "within_repo" || cls.kind === "unsafe_escape") {
            sourceKind = evidencePresent("directory");
            localPath = evidencePresent(cls);
          } else {
            const code = cls.code ?? "PNPM_INVALID_LOCAL_PATH";
            pushError2(diagnostics, code, file, locator, "Invalid directory resolution path");
            sourceKind = evidenceUnknown("Invalid directory resolution path", code);
            localPath = evidenceUnknown("Invalid directory resolution path", code);
          }
        }
      }
    } else if (rawType === "git" || !hasType && (hasRepo || hasCommit)) {
      if (hasTarball || hasDirectory || hasUrl || hasBin2 || hasArchive || hasPrefix || hasGitHosted) {
        failResolution("Conflicting pnpm git resolution fields");
      } else {
        const rawRepo = res["repo"];
        const rawCommit = res["commit"];
        integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
        localPath = evidenceAbsent();
        const commitValid = typeof rawCommit === "string" && GIT_COMMIT_SHA_RE.test(rawCommit) && !ZERO_OID_RE2.test(rawCommit);
        if (typeof rawRepo !== "string" || rawRepo.length === 0 || !commitValid) {
          const msg = "Git resolution requires non-empty repo and valid commit SHA";
          pushError2(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, msg);
          sourceKind = evidenceUnknown(msg, "PNPM_INVALID_RESOLUTION");
          resolvedUrl = evidenceUnknown(msg, "PNPM_INVALID_RESOLUTION");
          gitHosted = evidenceUnknown(msg, "PNPM_INVALID_RESOLUTION");
        } else {
          const urlRes = canonicalizeUrl(rawRepo, { gitHosted: true });
          if (!urlRes.ok) {
            pushError2(diagnostics, urlRes.code, file, locator, "Invalid git resolution URL");
            sourceKind = evidenceUnknown("Invalid git resolution URL", urlRes.code);
            resolvedUrl = evidenceUnknown("Invalid git resolution URL", urlRes.code);
            gitHosted = evidenceUnknown("Invalid git resolution URL", urlRes.code);
          } else {
            sourceKind = evidencePresent("git");
            resolvedUrl = evidencePresent(urlRes.value);
            gitHosted = evidencePresent(true);
          }
        }
      }
    } else if (rawType === "tarball" || !hasType && hasTarball) {
      if (hasRepo || hasCommit || hasDirectory || hasUrl || hasBin2 || hasArchive || hasPrefix) {
        failResolution("Conflicting pnpm tarball resolution fields");
      } else {
        integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
        localPath = evidenceAbsent();
        let gitHostedInvalid = false;
        let gitHostedFlag = false;
        if (hasGitHosted) {
          if (typeof res["gitHosted"] === "boolean") {
            gitHostedFlag = res["gitHosted"];
          } else {
            gitHostedInvalid = true;
            pushError2(
              diagnostics,
              "PNPM_INVALID_RESOLUTION",
              file,
              locator,
              "Invalid gitHosted flag in tarball resolution"
            );
          }
        }
        const rawTarball = res["tarball"];
        if (typeof rawTarball !== "string" || rawTarball.length === 0) {
          pushError2(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, "Invalid tarball resolution URL");
          sourceKind = evidenceUnknown("Invalid tarball resolution URL", "PNPM_INVALID_RESOLUTION");
          resolvedUrl = evidenceUnknown("Invalid tarball resolution URL", "PNPM_INVALID_RESOLUTION");
          gitHosted = evidenceUnknown("Invalid tarball resolution URL", "PNPM_INVALID_RESOLUTION");
        } else {
          const urlRes = canonicalizeUrl(rawTarball, { gitHosted: gitHostedFlag });
          if (!urlRes.ok) {
            pushError2(diagnostics, urlRes.code, file, locator, "Invalid tarball resolution URL");
            sourceKind = evidenceUnknown("Invalid tarball resolution URL", urlRes.code);
            resolvedUrl = evidenceUnknown("Invalid tarball resolution URL", urlRes.code);
            gitHosted = evidenceUnknown("Invalid tarball resolution URL", urlRes.code);
          } else {
            sourceKind = evidencePresent("tarball");
            resolvedUrl = evidencePresent(urlRes.value);
            gitHosted = gitHostedInvalid ? evidenceUnknown(
              "Invalid gitHosted flag in tarball resolution",
              "PNPM_INVALID_RESOLUTION"
            ) : evidencePresent(urlRes.value.isGitHosted);
          }
        }
      }
    } else if ((!hasType || rawType === "registry") && hasIntegrity && !hasTarball && !hasRepo && !hasCommit && !hasDirectory && !hasUrl && !hasBin2 && !hasArchive && !hasPrefix && !hasGitHosted) {
      sourceKind = evidencePresent("registry");
      resolvedUrl = evidenceAbsent();
      localPath = evidenceAbsent();
      gitHosted = evidencePresent(false);
      integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
    } else {
      failResolution("Unsupported or contradictory pnpm resolution object");
    }
  }
  return {
    locator,
    effectiveName,
    explicitName,
    derivedName,
    version,
    sourceKind,
    resolvedUrl,
    localPath,
    integrity,
    hasInstallScript: evidenceUnsupported(UNSUPPORTED_INSTALL_SCRIPT_REASON),
    prepare,
    bin: evidenceUnsupported(UNSUPPORTED_BIN_MAP_REASON),
    hasBin,
    inBundle: evidenceUnsupported(UNSUPPORTED_IN_BUNDLE_REASON),
    patched: evidenceUnsupported(UNSUPPORTED_PATCHED_REASON),
    isLink: evidenceUnsupported(UNSUPPORTED_IS_LINK_REASON),
    gitHosted
  };
}
__name(normalizePnpmPackageEntry, "normalizePnpmPackageEntry");
function normalizePnpmSnapshotEntry(snapshotKey, raw, file, diagnostics) {
  const baseKey = parsePnpmSnapshotBaseKey(snapshotKey);
  if (baseKey === null) {
    pushError2(diagnostics, "PNPM_INVALID_SNAPSHOT_KEY", file, snapshotKey, "Invalid pnpm snapshot key");
    return {
      snapshotKey,
      basePackageKey: "",
      patched: evidenceUnknown("Invalid pnpm snapshot key", "PNPM_INVALID_SNAPSHOT_KEY"),
      optional: evidenceUnknown("Invalid pnpm snapshot key", "PNPM_INVALID_SNAPSHOT_KEY")
    };
  }
  if (!isSafeObject(raw)) {
    pushError2(
      diagnostics,
      "PNPM_INVALID_SNAPSHOT_ENTRY",
      file,
      snapshotKey,
      "pnpm snapshot entry must be a mapping object"
    );
    return {
      snapshotKey,
      basePackageKey: baseKey,
      patched: evidenceUnknown("Invalid pnpm snapshot entry", "PNPM_INVALID_SNAPSHOT_ENTRY"),
      optional: evidenceUnknown("Invalid pnpm snapshot entry", "PNPM_INVALID_SNAPSHOT_ENTRY")
    };
  }
  const patched = parseOptionalBooleanField2(
    raw,
    "patched",
    file,
    snapshotKey,
    "PNPM_INVALID_SNAPSHOT_ENTRY",
    diagnostics
  );
  const optional = parseOptionalBooleanField2(
    raw,
    "optional",
    file,
    snapshotKey,
    "PNPM_INVALID_SNAPSHOT_ENTRY",
    diagnostics
  );
  return { snapshotKey, basePackageKey: baseKey, patched, optional };
}
__name(normalizePnpmSnapshotEntry, "normalizePnpmSnapshotEntry");
function validateOverridesSide(present, raw, file, diagnostics) {
  if (!present) return evidenceAbsent();
  if (!isSafeObject(raw)) {
    pushError2(diagnostics, "PNPM_INVALID_OVERRIDES", file, null, "pnpm overrides must be a mapping object");
    return evidenceUnknown("pnpm overrides must be a mapping object", "PNPM_INVALID_OVERRIDES");
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  for (const key of keys) {
    if (!isValidNonEmptyScalar(raw[key])) {
      pushError2(
        diagnostics,
        "PNPM_INVALID_OVERRIDES",
        file,
        key,
        "pnpm overrides entries must be non-empty strings"
      );
      return evidenceUnknown("Invalid pnpm overrides entry", "PNPM_INVALID_OVERRIDES");
    }
  }
  const treeRes = canonicalizeNestedTree(raw);
  if (!treeRes.ok || !isSafeObject(treeRes.tree)) {
    pushError2(diagnostics, "PNPM_INVALID_OVERRIDES", file, null, "Invalid pnpm overrides mapping");
    return evidenceUnknown("Invalid pnpm overrides mapping", "PNPM_INVALID_OVERRIDES");
  }
  return evidencePresent(treeRes.tree);
}
__name(validateOverridesSide, "validateOverridesSide");
function validatePatchedDependenciesSide(present, raw, file, diagnostics) {
  if (!present) return evidenceAbsent();
  if (!isSafeObject(raw)) {
    pushError2(
      diagnostics,
      "PNPM_INVALID_PATCHED_DEP",
      file,
      null,
      "pnpm patchedDependencies must be a mapping object"
    );
    return evidenceUnknown(
      "pnpm patchedDependencies must be a mapping object",
      "PNPM_INVALID_PATCHED_DEP"
    );
  }
  const map = /* @__PURE__ */ Object.create(null);
  const keys = Object.keys(raw).sort(compareCodePoint);
  for (const key of keys) {
    const entry = raw[key];
    if (!isSafeObject(entry)) {
      pushError2(
        diagnostics,
        "PNPM_INVALID_PATCHED_DEP",
        file,
        key,
        "pnpm patchedDependencies entry must be a mapping object"
      );
      map[key] = {
        key,
        path: evidenceUnknown("Invalid patchedDependency entry", "PNPM_INVALID_PATCHED_DEP"),
        hash: evidenceUnknown("Invalid patchedDependency entry", "PNPM_INVALID_PATCHED_DEP")
      };
      continue;
    }
    let pathEv;
    if (Object.hasOwn(entry, "path") && isValidNonEmptyScalar(entry["path"])) {
      pathEv = evidencePresent(entry["path"]);
    } else {
      pushError2(
        diagnostics,
        "PNPM_INVALID_PATCHED_DEP",
        file,
        key,
        "Invalid path in pnpm patchedDependencies entry"
      );
      pathEv = evidenceUnknown(
        "Invalid path in pnpm patchedDependencies entry",
        "PNPM_INVALID_PATCHED_DEP"
      );
    }
    let hashEv;
    if (Object.hasOwn(entry, "hash") && isValidNonEmptyScalar(entry["hash"])) {
      hashEv = evidencePresent(entry["hash"]);
    } else {
      pushError2(
        diagnostics,
        "PNPM_INVALID_PATCHED_DEP",
        file,
        key,
        "Invalid hash in pnpm patchedDependencies entry"
      );
      hashEv = evidenceUnknown(
        "Invalid hash in pnpm patchedDependencies entry",
        "PNPM_INVALID_PATCHED_DEP"
      );
    }
    map[key] = { key, path: pathEv, hash: hashEv };
  }
  return evidencePresent(map);
}
__name(validatePatchedDependenciesSide, "validatePatchedDependenciesSide");
function normalizePnpmPair(file, baseText, headText, options) {
  const changeKind = baseText === null ? "baseline" : "diff";
  const diagnostics = [];
  if (headText === null) {
    pushError2(
      diagnostics,
      "PNPM_MISSING_HEAD",
      file,
      null,
      "Head lockfile content is required; deleted lockfiles must be skipped before normalization"
    );
    return emptyDelta2(file, changeKind, diagnostics);
  }
  let baseDoc = null;
  if (baseText !== null) {
    baseDoc = parsePnpmLayerA(baseText, file, options, diagnostics);
  }
  const headDoc = parsePnpmLayerA(headText, file, options, diagnostics);
  if (baseText !== null && baseDoc === null || headDoc === null) {
    return emptyDelta2(file, changeKind, diagnostics);
  }
  const lockfileDir = extractLockfileDir2(file);
  const basePackages = baseDoc?.packages ?? null;
  const headPackages = headDoc.packages;
  const pkgKeys = /* @__PURE__ */ new Set();
  if (basePackages !== null) {
    for (const key of Object.keys(basePackages)) pkgKeys.add(key);
  }
  for (const key of Object.keys(headPackages)) pkgKeys.add(key);
  const changedPairs = [];
  const added = [];
  const removed = [];
  let unchangedCount = 0;
  for (const pkgKey of [...pkgKeys].sort(compareCodePoint)) {
    const inBase = basePackages !== null && Object.hasOwn(basePackages, pkgKey);
    const inHead = Object.hasOwn(headPackages, pkgKey);
    const rawBase = inBase ? basePackages[pkgKey] : void 0;
    const rawHead = inHead ? headPackages[pkgKey] : void 0;
    if (inBase && inHead && structuralDeepEqual2(rawBase, rawHead)) {
      unchangedCount += 1;
      continue;
    }
    if (inBase && inHead) {
      changedPairs.push({
        key: pkgKey,
        base: normalizePnpmPackageEntry(pkgKey, rawBase, lockfileDir, file, diagnostics),
        head: normalizePnpmPackageEntry(pkgKey, rawHead, lockfileDir, file, diagnostics)
      });
    } else if (inHead) {
      added.push(normalizePnpmPackageEntry(pkgKey, rawHead, lockfileDir, file, diagnostics));
    } else if (inBase) {
      removed.push(normalizePnpmPackageEntry(pkgKey, rawBase, lockfileDir, file, diagnostics));
    }
  }
  const baseSnapshots = baseDoc?.snapshots ?? null;
  const headSnapshots = headDoc.snapshots;
  const snapKeys = /* @__PURE__ */ new Set();
  if (baseSnapshots !== null) {
    for (const key of Object.keys(baseSnapshots)) snapKeys.add(key);
  }
  for (const key of Object.keys(headSnapshots)) snapKeys.add(key);
  const snapshotChangedPairs = [];
  const snapshotAdded = [];
  const snapshotRemoved = [];
  let snapshotUnchangedCount = 0;
  for (const snapKey of [...snapKeys].sort(compareCodePoint)) {
    const inBase = baseSnapshots !== null && Object.hasOwn(baseSnapshots, snapKey);
    const inHead = Object.hasOwn(headSnapshots, snapKey);
    const rawBase = inBase ? baseSnapshots[snapKey] : void 0;
    const rawHead = inHead ? headSnapshots[snapKey] : void 0;
    if (inBase && inHead && structuralDeepEqual2(rawBase, rawHead)) {
      snapshotUnchangedCount += 1;
      continue;
    }
    if (inBase && inHead) {
      snapshotChangedPairs.push({
        key: snapKey,
        base: normalizePnpmSnapshotEntry(snapKey, rawBase, file, diagnostics),
        head: normalizePnpmSnapshotEntry(snapKey, rawHead, file, diagnostics)
      });
    } else if (inHead) {
      snapshotAdded.push(normalizePnpmSnapshotEntry(snapKey, rawHead, file, diagnostics));
    } else if (inBase) {
      snapshotRemoved.push(normalizePnpmSnapshotEntry(snapKey, rawBase, file, diagnostics));
    }
  }
  let overridesBase;
  let overridesHead;
  if (changeKind === "diff" && baseDoc !== null && baseDoc.hasOverrides === headDoc.hasOverrides && structuralDeepEqual2(baseDoc.overrides, headDoc.overrides)) {
    overridesBase = evidenceAbsent();
    overridesHead = evidenceAbsent();
  } else {
    overridesBase = validateOverridesSide(
      baseDoc?.hasOverrides ?? false,
      baseDoc?.overrides,
      file,
      diagnostics
    );
    overridesHead = validateOverridesSide(
      headDoc.hasOverrides,
      headDoc.overrides,
      file,
      diagnostics
    );
  }
  let patchedDependenciesBase;
  let patchedDependenciesHead;
  if (changeKind === "diff" && baseDoc !== null && baseDoc.hasPatchedDependencies === headDoc.hasPatchedDependencies && structuralDeepEqual2(baseDoc.patchedDependencies, headDoc.patchedDependencies)) {
    patchedDependenciesBase = evidenceAbsent();
    patchedDependenciesHead = evidenceAbsent();
  } else {
    patchedDependenciesBase = validatePatchedDependenciesSide(
      baseDoc?.hasPatchedDependencies ?? false,
      baseDoc?.patchedDependencies,
      file,
      diagnostics
    );
    patchedDependenciesHead = validatePatchedDependenciesSide(
      headDoc.hasPatchedDependencies,
      headDoc.patchedDependencies,
      file,
      diagnostics
    );
  }
  diagnostics.sort(compareDiagnostics2);
  return {
    file,
    format: "pnpm-v9",
    changeKind,
    changedPairs,
    added,
    removed,
    unchangedCount,
    snapshotChangedPairs,
    snapshotAdded,
    snapshotRemoved,
    snapshotUnchangedCount,
    overridesBase,
    overridesHead,
    patchedDependenciesBase,
    patchedDependenciesHead,
    diagnostics
  };
}
__name(normalizePnpmPair, "normalizePnpmPair");

// src/adapters/policy.ts
import { createHash } from "node:crypto";
var SCOPED_REGISTRY_LOOSE_RE = /^@([^:\s/]+):registry$/i;
var VALID_NPM_SCOPE_RE = /^@[a-z0-9._~-]+$/;
var DISALLOWED_QUERY_CHAR_RE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Default_Ignorable_Code_Point}]/u;
var QUERY_NON_VISIBLE_RE = /[\p{White_Space}\p{Z}]/gu;
var HAS_VISIBLE_ALNUM_RE = /[\p{L}\p{N}]/u;
var PNPM_WORKSPACE_FIELDS = [
  "allowBuilds",
  "onlyBuiltDependencies",
  "ignoredBuiltDependencies",
  "dangerouslyAllowAllBuilds",
  "trustPolicy",
  "trustPolicyExclude",
  "minimumReleaseAge",
  "overrides",
  "patchedDependencies"
];
function isNonNegativeSafeInt3(value) {
  return Number.isSafeInteger(value) && value >= 0;
}
__name(isNonNegativeSafeInt3, "isNonNegativeSafeInt");
function resolvePolicyLimits(options, file) {
  const maxFileBytes = options?.maxFileBytes ?? MAX_FILE_BYTES;
  const maxDepth = options?.maxDepth ?? MAX_DEPTH;
  const maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  const maxScalarBytes = options?.maxScalarBytes ?? MAX_SCALAR_BYTES;
  if (!isNonNegativeSafeInt3(maxFileBytes) || !isNonNegativeSafeInt3(maxEntries) || !isNonNegativeSafeInt3(maxScalarBytes) || !Number.isSafeInteger(maxDepth) || maxDepth < 1) {
    return {
      ok: false,
      diagnostic: makeDiagnostic("PARSE_INVALID_OPTIONS", file, null, "Invalid parser limit options")
    };
  }
  return {
    ok: true,
    limits: { maxFileBytes, maxDepth, maxEntries, maxScalarBytes }
  };
}
__name(resolvePolicyLimits, "resolvePolicyLimits");
function makeDiagnostic(code, file, entryKey, message) {
  return { level: "error", code, file, entryKey, message };
}
__name(makeDiagnostic, "makeDiagnostic");
function sortDiagnostics(diagnostics) {
  return diagnostics.sort(
    (a, b) => DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] || compareCodePoint(a.code, b.code) || compareCodePoint(a.file ?? "", b.file ?? "") || compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") || compareCodePoint(a.message, b.message)
  );
}
__name(sortDiagnostics, "sortDiagnostics");
function structuralDeepEqual3(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }
  const stack = [[a, b]];
  while (stack.length > 0) {
    const pair = stack.pop();
    const left = pair[0];
    const right = pair[1];
    if (left === right) continue;
    if (typeof left !== "object" || typeof right !== "object" || left === null || right === null) {
      return false;
    }
    const leftIsArr = Array.isArray(left);
    const rightIsArr = Array.isArray(right);
    if (leftIsArr || rightIsArr) {
      if (!leftIsArr || !rightIsArr || left.length !== right.length) {
        return false;
      }
      for (let i = 0; i < left.length; i += 1) {
        stack.push([left[i], right[i]]);
      }
      continue;
    }
    if (!isSafeObject(left) || !isSafeObject(right)) {
      return false;
    }
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) {
      return false;
    }
    for (let i = 0; i < leftKeys.length; i += 1) {
      const key = leftKeys[i];
      if (!Object.hasOwn(right, key)) {
        return false;
      }
      stack.push([left[key], right[key]]);
    }
  }
  return true;
}
__name(structuralDeepEqual3, "structuralDeepEqual");
function hasControlChars(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}
__name(hasControlChars, "hasControlChars");
function isValidPolicyString(value, maxScalarBytes) {
  return typeof value === "string" && value.length > 0 && value.trim().length > 0 && !hasControlChars(value) && checkScalarBytes(value, maxScalarBytes).ok;
}
__name(isValidPolicyString, "isValidPolicyString");
function createEmptyNpmrcSnapshot() {
  return {
    ignoreScripts: evidenceAbsent(),
    defaultRegistry: evidenceAbsent(),
    scopedRegistries: evidenceAbsent()
  };
}
__name(createEmptyNpmrcSnapshot, "createEmptyNpmrcSnapshot");
function createUnknownNpmrcSnapshot(reason, code) {
  return {
    ignoreScripts: evidenceUnknown(reason, code),
    defaultRegistry: evidenceUnknown(reason, code),
    scopedRegistries: evidenceUnknown(reason, code)
  };
}
__name(createUnknownNpmrcSnapshot, "createUnknownNpmrcSnapshot");
function createEmptyPnpmWorkspaceSnapshot() {
  return {
    allowBuilds: evidenceAbsent(),
    onlyBuiltDependencies: evidenceAbsent(),
    ignoredBuiltDependencies: evidenceAbsent(),
    dangerouslyAllowAllBuilds: evidenceAbsent(),
    trustPolicy: evidenceAbsent(),
    trustPolicyExclude: evidenceAbsent(),
    minimumReleaseAge: evidenceAbsent(),
    overrides: evidenceAbsent(),
    patchedDependencies: evidenceAbsent()
  };
}
__name(createEmptyPnpmWorkspaceSnapshot, "createEmptyPnpmWorkspaceSnapshot");
function createUnknownPnpmWorkspaceSnapshot(reason, code) {
  return {
    allowBuilds: evidenceUnknown(reason, code),
    onlyBuiltDependencies: evidenceUnknown(reason, code),
    ignoredBuiltDependencies: evidenceUnknown(reason, code),
    dangerouslyAllowAllBuilds: evidenceUnknown(reason, code),
    trustPolicy: evidenceUnknown(reason, code),
    trustPolicyExclude: evidenceUnknown(reason, code),
    minimumReleaseAge: evidenceUnknown(reason, code),
    overrides: evidenceUnknown(reason, code),
    patchedDependencies: evidenceUnknown(reason, code)
  };
}
__name(createUnknownPnpmWorkspaceSnapshot, "createUnknownPnpmWorkspaceSnapshot");
function createEmptyPackageJsonSnapshot() {
  return {
    allowScripts: evidenceAbsent(),
    overrides: evidenceAbsent(),
    pnpmOnlyBuiltDependencies: evidenceAbsent(),
    pnpmNeverBuiltDependencies: evidenceAbsent(),
    pnpmOverrides: evidenceAbsent(),
    pnpmPatchedDependencies: evidenceAbsent()
  };
}
__name(createEmptyPackageJsonSnapshot, "createEmptyPackageJsonSnapshot");
function createUnknownPackageJsonSnapshot(reason, code) {
  return {
    allowScripts: evidenceUnknown(reason, code),
    overrides: evidenceUnknown(reason, code),
    pnpmOnlyBuiltDependencies: evidenceUnknown(reason, code),
    pnpmNeverBuiltDependencies: evidenceUnknown(reason, code),
    pnpmOverrides: evidenceUnknown(reason, code),
    pnpmPatchedDependencies: evidenceUnknown(reason, code)
  };
}
__name(createUnknownPackageJsonSnapshot, "createUnknownPackageJsonSnapshot");
function trimAsciiSpaces(text) {
  let start = 0;
  let end = text.length;
  while (start < end) {
    const code = text.charCodeAt(start);
    if (code !== 32 && code !== 9) break;
    start += 1;
  }
  while (end > start) {
    const code = text.charCodeAt(end - 1);
    if (code !== 32 && code !== 9) break;
    end -= 1;
  }
  return text.slice(start, end);
}
__name(trimAsciiSpaces, "trimAsciiSpaces");
function splitUnquotedInlineComment(text) {
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch === 92) {
      i += 1;
      continue;
    }
    if (ch === 35 || ch === 59) {
      return {
        value: trimAsciiSpaces(text.slice(0, i)),
        comment: text.slice(i)
      };
    }
  }
  return { value: trimAsciiSpaces(text), comment: "" };
}
__name(splitUnquotedInlineComment, "splitUnquotedInlineComment");
function stripUnquotedInlineComment(text) {
  return splitUnquotedInlineComment(text).value;
}
__name(stripUnquotedInlineComment, "stripUnquotedInlineComment");
function parseQuotedSegment(text) {
  const quote = text.charCodeAt(0);
  let out = "";
  let i = 1;
  while (i < text.length) {
    const ch = text.charCodeAt(i);
    if (ch === 92 && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next === quote || next === 92) {
        out += text[i + 1];
        i += 2;
        continue;
      }
      out += text[i] + text[i + 1];
      i += 2;
      continue;
    }
    if (ch === quote) {
      const rest = trimAsciiSpaces(text.slice(i + 1));
      if (rest.length === 0 || rest.charCodeAt(0) === 35 || rest.charCodeAt(0) === 59) {
        return { ok: true, value: out };
      }
      return { ok: false };
    }
    out += text[i];
    i += 1;
  }
  return { ok: false };
}
__name(parseQuotedSegment, "parseQuotedSegment");
function splitNpmrcLine(trimmed) {
  const first = trimmed.charCodeAt(0);
  if (first === 34 || first === 39) {
    const quote = first;
    let out = "";
    let i = 1;
    while (i < trimmed.length) {
      const ch = trimmed.charCodeAt(i);
      if (ch === 92 && i + 1 < trimmed.length) {
        const next = trimmed.charCodeAt(i + 1);
        if (next === quote || next === 92) {
          out += trimmed[i + 1];
          i += 2;
          continue;
        }
        out += trimmed[i] + trimmed[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) {
        let pos = i + 1;
        while (pos < trimmed.length) {
          const code = trimmed.charCodeAt(pos);
          if (code !== 32 && code !== 9) break;
          pos += 1;
        }
        if (pos >= trimmed.length) {
          return { kind: "bare", key: out };
        }
        const nextCode = trimmed.charCodeAt(pos);
        if (nextCode === 35 || nextCode === 59) {
          return { kind: "bare", key: out };
        }
        if (nextCode === 61) {
          return {
            kind: "assign",
            key: out,
            rawVal: trimAsciiSpaces(trimmed.slice(pos + 1))
          };
        }
        return { kind: "malformed_key", raw: trimmed };
      }
      out += trimmed[i];
      i += 1;
    }
    return { kind: "unbalanced_key", raw: trimmed };
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed.charCodeAt(i);
    if (ch === 92 && i + 1 < trimmed.length) {
      i += 1;
      continue;
    }
    if (ch === 35 || ch === 59) {
      return { kind: "bare", key: trimAsciiSpaces(trimmed.slice(0, i)) };
    }
    if (ch === 61) {
      return {
        kind: "assign",
        key: trimAsciiSpaces(trimmed.slice(0, i)),
        rawVal: trimAsciiSpaces(trimmed.slice(i + 1))
      };
    }
  }
  return { kind: "bare", key: trimmed };
}
__name(splitNpmrcLine, "splitNpmrcLine");
function authorityHasChars(urlToken, chars) {
  const schemeEnd = urlToken.indexOf("://");
  if (schemeEnd === -1) return false;
  const afterSlashes = urlToken.slice(schemeEnd + 3);
  let authorityEnd = afterSlashes.length;
  const slashIdx = afterSlashes.indexOf("/");
  if (slashIdx !== -1 && slashIdx < authorityEnd) authorityEnd = slashIdx;
  const queryIdx = afterSlashes.indexOf("?");
  if (queryIdx !== -1 && queryIdx < authorityEnd) authorityEnd = queryIdx;
  const authority = afterSlashes.slice(0, authorityEnd);
  return chars.some((c) => authority.includes(c));
}
__name(authorityHasChars, "authorityHasChars");
function hasOpaqueQueryComponent(rawUrl) {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1) return false;
  const hashIdx = rawUrl.indexOf("#", qIdx + 1);
  const rawQuery = hashIdx === -1 ? rawUrl.slice(qIdx + 1) : rawUrl.slice(qIdx + 1, hashIdx);
  if (rawQuery.length === 0) return false;
  for (const part of rawQuery.split("&")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) return true;
    const keyPart = part.slice(0, eqIdx);
    const valPart = part.slice(eqIdx + 1);
    let decodedKey;
    let decodedVal;
    try {
      decodedKey = decodeURIComponent(keyPart.replaceAll("+", " "));
      decodedVal = decodeURIComponent(valPart.replaceAll("+", " "));
    } catch {
      return true;
    }
    if (DISALLOWED_QUERY_CHAR_RE.test(decodedKey) || DISALLOWED_QUERY_CHAR_RE.test(decodedVal)) {
      return true;
    }
    const visibleKey = decodedKey.replaceAll(QUERY_NON_VISIBLE_RE, "");
    const visibleVal = decodedVal.replaceAll("=", "").replaceAll(QUERY_NON_VISIBLE_RE, "");
    if (!HAS_VISIBLE_ALNUM_RE.test(visibleKey) || !HAS_VISIBLE_ALNUM_RE.test(visibleVal)) {
      return true;
    }
  }
  return false;
}
__name(hasOpaqueQueryComponent, "hasOpaqueQueryComponent");
function parseNpmrcRegistryUrl(rawVal) {
  if (rawVal.length === 0) {
    return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
  }
  const first = rawVal.charCodeAt(0);
  if (first === 34 || first === 39) {
    const parsed = parseQuotedSegment(rawVal);
    if (!parsed.ok) {
      return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
    }
    if (parsed.value.includes("${")) {
      return { ok: false, code: "NPMRC_ENV_INTERPOLATION" };
    }
    if (authorityHasChars(parsed.value, ["#"]) || hasOpaqueQueryComponent(parsed.value)) {
      return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
    }
    return { ok: true, value: parsed.value };
  }
  let firstWs = rawVal.length;
  for (let i = 0; i < rawVal.length; i += 1) {
    const code = rawVal.charCodeAt(i);
    if (code === 32 || code === 9) {
      firstWs = i;
      break;
    }
  }
  const firstToken = rawVal.slice(0, firstWs);
  if (authorityHasChars(firstToken, [";", "#"])) {
    return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
  }
  const { value, comment } = splitUnquotedInlineComment(rawVal);
  if (comment.length > 0 && comment.includes("@")) {
    const schemeEnd = value.indexOf("://");
    if (schemeEnd !== -1 && value.indexOf("/", schemeEnd + 3) === -1) {
      return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
    }
  }
  if (value.includes("${")) {
    return { ok: false, code: "NPMRC_ENV_INTERPOLATION" };
  }
  if (hasOpaqueQueryComponent(value)) {
    return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
  }
  return { ok: true, value };
}
__name(parseNpmrcRegistryUrl, "parseNpmrcRegistryUrl");
function parseNpmrcValue(rawVal) {
  if (rawVal.length === 0) {
    return { ok: true, value: "" };
  }
  const first = rawVal.charCodeAt(0);
  if (first === 34 || first === 39) {
    return parseQuotedSegment(rawVal);
  }
  return { ok: true, value: stripUnquotedInlineComment(rawVal) };
}
__name(parseNpmrcValue, "parseNpmrcValue");
function hasInvalidNpmrcChar(text) {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 65279 || code === 127) return true;
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    if (code === 13 && text.charCodeAt(i + 1) !== 10) return true;
  }
  return false;
}
__name(hasInvalidNpmrcChar, "hasInvalidNpmrcChar");
function digestCanonicalUrlQuery(url) {
  const qIdx = url.pathQuery.indexOf("?");
  if (qIdx === -1) return url;
  const pathname = url.pathQuery.slice(0, qIdx);
  const rawQuery = url.pathQuery.slice(qIdx + 1);
  const pairs = [];
  for (const part of rawQuery.split("&")) {
    if (part.length === 0) continue;
    const eqIdx = part.indexOf("=");
    const encodedKey = eqIdx === -1 ? part : part.slice(0, eqIdx);
    const encodedVal = eqIdx === -1 ? "" : part.slice(eqIdx + 1);
    const digest = createHash("sha256").update("lockdiff-guard:npmrc-query:v1\0").update(encodedKey).update("\0").update(encodedVal).digest("hex");
    pairs.push([encodedKey, digest]);
  }
  pairs.sort((a, b) => compareCodePoint(a[0], b[0]) || compareCodePoint(a[1], b[1]));
  const pathQuery = `${pathname}?${pairs.map(([k, d]) => `${k}=sha256:${d}`).join("&")}`;
  return {
    ...url,
    pathQuery
  };
}
__name(digestCanonicalUrlQuery, "digestCanonicalUrlQuery");
function isValidNpmScope(scope) {
  return scope !== "@." && scope !== "@.." && VALID_NPM_SCOPE_RE.test(scope);
}
__name(isValidNpmScope, "isValidNpmScope");
function parseNpmrcText(text, file, options, diagnostics) {
  const resolved = resolvePolicyLimits(options, file);
  if (!resolved.ok) {
    diagnostics.push(resolved.diagnostic);
    return createUnknownNpmrcSnapshot(resolved.diagnostic.message, resolved.diagnostic.code);
  }
  const { limits } = resolved;
  const sizeCheck = checkFileSize(Buffer.byteLength(text, "utf8"), limits.maxFileBytes);
  if (!sizeCheck.ok) {
    const msg = "Policy file exceeds maximum allowed byte size";
    diagnostics.push(makeDiagnostic("LIMIT_FILE_TOO_LARGE", file, null, msg));
    return createUnknownNpmrcSnapshot(msg, "LIMIT_FILE_TOO_LARGE");
  }
  if (hasInvalidNpmrcChar(text)) {
    const msg = "Invalid control character or BOM in .npmrc";
    diagnostics.push(makeDiagnostic("NPMRC_INVALID_CHAR", file, null, msg));
    return createUnknownNpmrcSnapshot(msg, "NPMRC_INVALID_CHAR");
  }
  const lines = text.split(/\r\n|\n/);
  if (lines.length > limits.maxEntries) {
    const msg = "Policy file exceeds maximum allowed line count";
    diagnostics.push(makeDiagnostic("LIMIT_ENTRIES_EXCEEDED", file, null, msg));
    return createUnknownNpmrcSnapshot(msg, "LIMIT_ENTRIES_EXCEEDED");
  }
  let wholeFileError = null;
  let ignoreScripts = evidenceAbsent();
  let defaultRegistry = evidenceAbsent();
  let scopedError = null;
  const scopedEntries = /* @__PURE__ */ new Map();
  const seenKeys = /* @__PURE__ */ new Set();
  const setWholeFileError = /* @__PURE__ */ __name((code, reason) => {
    if (wholeFileError === null) {
      wholeFileError = { code, reason };
    }
  }, "setWholeFileError");
  const setIgnoreError = /* @__PURE__ */ __name((code, reason) => {
    if (ignoreScripts.status !== "unknown") {
      ignoreScripts = evidenceUnknown(reason, code);
    }
  }, "setIgnoreError");
  const setRegistryError = /* @__PURE__ */ __name((code, reason) => {
    if (defaultRegistry.status !== "unknown") {
      defaultRegistry = evidenceUnknown(reason, code);
    }
  }, "setRegistryError");
  const setScopedError = /* @__PURE__ */ __name((code, reason) => {
    if (scopedError === null) {
      scopedError = { code, reason };
    }
  }, "setScopedError");
  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const lineKey = `line:${lineNumber}`;
    const line = lines[i];
    if (!checkScalarBytes(line, limits.maxScalarBytes).ok) {
      const msg = `Line ${lineNumber} exceeds maximum allowed byte size`;
      diagnostics.push(makeDiagnostic("LIMIT_SCALAR_TOO_LARGE", file, lineKey, msg));
      setWholeFileError("LIMIT_SCALAR_TOO_LARGE", msg);
      continue;
    }
    const trimmed = trimAsciiSpaces(line);
    if (trimmed.length === 0 || trimmed.charCodeAt(0) === 35 || trimmed.charCodeAt(0) === 59) {
      continue;
    }
    if (trimmed.charCodeAt(0) === 91) {
      const msg = `Unsupported INI section header on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_UNSUPPORTED_SECTION", file, lineKey, msg));
      setWholeFileError("NPMRC_UNSUPPORTED_SECTION", msg);
      continue;
    }
    const split = splitNpmrcLine(trimmed);
    if (split.kind === "unbalanced_key" || split.kind === "malformed_key") {
      const hasEq = split.raw.includes("=");
      const lowerRaw = split.raw.toLowerCase();
      if (!hasEq || lowerRaw.includes("ignore-scripts") || lowerRaw.includes("registry")) {
        const msg = `Malformed quoted key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_SYNTAX_ERROR", file, lineKey, msg));
        setWholeFileError("NPMRC_SYNTAX_ERROR", msg);
      }
      continue;
    }
    if (split.key.includes("${")) {
      const msg = `Environment interpolation is not allowed in .npmrc key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_ENV_INTERPOLATION", file, lineKey, msg));
      setWholeFileError("NPMRC_ENV_INTERPOLATION", msg);
      continue;
    }
    if (split.kind === "bare") {
      const key2 = split.key;
      if (key2 === "ignore-scripts") {
        if (seenKeys.has("ignore-scripts")) {
          const msg = `Duplicate ignore-scripts key on line ${lineNumber}`;
          diagnostics.push(makeDiagnostic("NPMRC_DUPLICATE_KEY", file, "ignore-scripts", msg));
          setIgnoreError("NPMRC_DUPLICATE_KEY", msg);
          continue;
        }
        seenKeys.add("ignore-scripts");
        if (ignoreScripts.status !== "unknown") {
          ignoreScripts = evidencePresent(true);
        }
      } else if (key2 === "registry") {
        seenKeys.add("registry");
        const msg = `Missing value for registry on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, "registry", msg));
        setRegistryError("NPMRC_INVALID_VALUE", msg);
      } else if (SCOPED_REGISTRY_LOOSE_RE.test(key2)) {
        const msg = `Missing value for scoped registry on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, lineKey, msg));
        setScopedError("NPMRC_INVALID_VALUE", msg);
      } else if (key2.toLowerCase() === "ignore-scripts") {
        const msg = `Ambiguous casing for ignore-scripts key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
        setIgnoreError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      } else if (key2.toLowerCase() === "registry") {
        const msg = `Ambiguous casing for registry key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
        setRegistryError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      }
      continue;
    }
    const key = split.key;
    const rawVal = split.rawVal;
    let targetKind = null;
    let scope = "";
    if (key === "ignore-scripts") {
      targetKind = "ignore-scripts";
    } else if (key === "registry") {
      targetKind = "registry";
    } else if (SCOPED_REGISTRY_LOOSE_RE.test(key)) {
      if (!key.endsWith(":registry")) {
        const msg = `Invalid scoped registry key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_KEY", file, lineKey, msg));
        setScopedError("NPMRC_INVALID_KEY", msg);
        continue;
      }
      const candidateScope = key.slice(0, key.length - ":registry".length);
      if (!isValidNpmScope(candidateScope)) {
        const msg = `Invalid scoped registry key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_KEY", file, lineKey, msg));
        setScopedError("NPMRC_INVALID_KEY", msg);
        continue;
      }
      targetKind = "scoped";
      scope = candidateScope;
    } else if (key.toLowerCase() === "ignore-scripts") {
      const msg = `Ambiguous casing for ignore-scripts key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
      setIgnoreError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      continue;
    } else if (key.toLowerCase() === "registry") {
      const msg = `Ambiguous casing for registry key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
      setRegistryError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      continue;
    }
    if (targetKind === null) {
      continue;
    }
    const dedupeKey = targetKind === "scoped" ? `${scope}:registry` : targetKind;
    const entryKey = targetKind === "scoped" ? lineKey : targetKind;
    const keyLabel = targetKind === "scoped" ? "scoped registry" : targetKind;
    if (seenKeys.has(dedupeKey)) {
      const msg = `Duplicate ${keyLabel} key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_DUPLICATE_KEY", file, entryKey, msg));
      if (targetKind === "ignore-scripts") setIgnoreError("NPMRC_DUPLICATE_KEY", msg);
      else if (targetKind === "registry") setRegistryError("NPMRC_DUPLICATE_KEY", msg);
      else setScopedError("NPMRC_DUPLICATE_KEY", msg);
      continue;
    }
    seenKeys.add(dedupeKey);
    if (targetKind === "ignore-scripts") {
      const parsedVal = parseNpmrcValue(rawVal);
      if (!parsedVal.ok) {
        const msg = `Invalid value for ${keyLabel} on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, entryKey, msg));
        setIgnoreError("NPMRC_INVALID_VALUE", msg);
        continue;
      }
      const value = parsedVal.value;
      if (value.includes("${")) {
        const msg = `Environment interpolation is not allowed in ${keyLabel} value on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_ENV_INTERPOLATION", file, entryKey, msg));
        setIgnoreError("NPMRC_ENV_INTERPOLATION", msg);
        continue;
      }
      if (value === "true") {
        if (ignoreScripts.status !== "unknown") {
          ignoreScripts = evidencePresent(true);
        }
      } else if (value === "false") {
        if (ignoreScripts.status !== "unknown") {
          ignoreScripts = evidencePresent(false);
        }
      } else {
        const msg = `Invalid boolean value for ignore-scripts on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, "ignore-scripts", msg));
        setIgnoreError("NPMRC_INVALID_VALUE", msg);
      }
      continue;
    }
    const parsedReg = parseNpmrcRegistryUrl(rawVal);
    if (!parsedReg.ok) {
      const msg = parsedReg.code === "NPMRC_ENV_INTERPOLATION" ? `Environment interpolation is not allowed in ${keyLabel} value on line ${lineNumber}` : `Invalid URL for ${keyLabel} on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic(parsedReg.code, file, entryKey, msg));
      if (targetKind === "registry") setRegistryError(parsedReg.code, msg);
      else setScopedError(parsedReg.code, msg);
      continue;
    }
    const canonical = canonicalizeUrl(parsedReg.value);
    if (!canonical.ok || canonical.value.scheme !== "https" && canonical.value.scheme !== "http") {
      const msg = `Invalid URL for ${keyLabel} on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_INVALID_REGISTRY_URL", file, entryKey, msg));
      if (targetKind === "registry") setRegistryError("NPMRC_INVALID_REGISTRY_URL", msg);
      else setScopedError("NPMRC_INVALID_REGISTRY_URL", msg);
      continue;
    }
    const digested = digestCanonicalUrlQuery(canonical.value);
    if (targetKind === "registry") {
      if (defaultRegistry.status !== "unknown") {
        defaultRegistry = evidencePresent(digested);
      }
    } else {
      scopedEntries.set(scope, digested);
    }
  }
  if (wholeFileError !== null) {
    const err = wholeFileError;
    return createUnknownNpmrcSnapshot(err.reason, err.code);
  }
  let scopedRegistries;
  if (scopedError !== null) {
    const err = scopedError;
    scopedRegistries = evidenceUnknown(err.reason, err.code);
  } else if (scopedEntries.size === 0) {
    scopedRegistries = evidenceAbsent();
  } else {
    const sortedScopes = [...scopedEntries.keys()].sort(compareCodePoint);
    const map = /* @__PURE__ */ Object.create(null);
    for (const s of sortedScopes) {
      map[s] = scopedEntries.get(s);
    }
    scopedRegistries = evidencePresent(map);
  }
  return { ignoreScripts, defaultRegistry, scopedRegistries };
}
__name(parseNpmrcText, "parseNpmrcText");
function failField(diagnostics, file, entryKey, reason, code = "POLICY_INVALID_FIELD") {
  diagnostics.push(makeDiagnostic(code, file, entryKey, reason));
  return evidenceUnknown(reason, code);
}
__name(failField, "failField");
function validateStringArrayField(raw, file, entryKey, maxScalarBytes, diagnostics) {
  if (!Array.isArray(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected array of strings`);
  }
  const unique = /* @__PURE__ */ new Set();
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!isValidPolicyString(item, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected array of non-empty strings`);
    }
    unique.add(item);
  }
  return evidencePresent([...unique].sort(compareCodePoint));
}
__name(validateStringArrayField, "validateStringArrayField");
function validateAllowBuildsField(raw, file, entryKey, maxScalarBytes, diagnostics) {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const out = /* @__PURE__ */ Object.create(null);
  for (const key of keys) {
    if (!isValidPolicyString(key, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (typeof val === "boolean" || isValidPolicyString(val, maxScalarBytes)) {
      out[key] = val;
    } else {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected boolean or non-empty string values`
      );
    }
  }
  return evidencePresent(out);
}
__name(validateAllowBuildsField, "validateAllowBuildsField");
function validateAllowScriptsField(raw, file, entryKey, maxScalarBytes, diagnostics) {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const out = /* @__PURE__ */ Object.create(null);
  for (const key of keys) {
    if (!isValidPolicyString(key, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (typeof val !== "boolean") {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected boolean values`
      );
    }
    out[key] = val;
  }
  return evidencePresent(out);
}
__name(validateAllowScriptsField, "validateAllowScriptsField");
function validateFlatStringMapOverrides(raw, file, entryKey, limits, diagnostics) {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const temp = /* @__PURE__ */ Object.create(null);
  for (const key of keys) {
    if (!isValidPolicyString(key, limits.maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (!isValidPolicyString(val, limits.maxScalarBytes)) {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected non-empty string values`
      );
    }
    temp[key] = val;
  }
  const canon = canonicalizeNestedTree(temp, {
    maxDepth: limits.maxDepth,
    maxEntries: limits.maxEntries,
    maxScalarBytes: limits.maxScalarBytes
  });
  if (!canon.ok) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}'`, canon.code);
  }
  return evidencePresent(canon.tree);
}
__name(validateFlatStringMapOverrides, "validateFlatStringMapOverrides");
function validateNestedOverrides(raw, file, entryKey, limits, diagnostics) {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const stack = [
    { obj: raw, depth: 1 }
  ];
  let entries = 0;
  while (stack.length > 0) {
    const frame = stack.pop();
    if (frame.depth > limits.maxDepth) {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Policy field '${entryKey}' exceeds maximum depth`,
        "LIMIT_DEPTH_EXCEEDED"
      );
    }
    const keys = Object.keys(frame.obj);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      entries += 1;
      if (entries > limits.maxEntries) {
        return failField(
          diagnostics,
          file,
          entryKey,
          `Policy field '${entryKey}' exceeds maximum entry count`,
          "LIMIT_ENTRIES_EXCEEDED"
        );
      }
      if (!isValidPolicyString(key, limits.maxScalarBytes)) {
        return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
      }
      const val = frame.obj[key];
      if (isSafeObject(val)) {
        stack.push({ obj: val, depth: frame.depth + 1 });
      } else if (!isValidPolicyString(val, limits.maxScalarBytes)) {
        return failField(
          diagnostics,
          file,
          entryKey,
          `Invalid policy field '${entryKey}': expected non-empty string or nested object values`
        );
      }
    }
  }
  const canon = canonicalizeNestedTree(raw, {
    maxDepth: limits.maxDepth,
    maxEntries: limits.maxEntries,
    maxScalarBytes: limits.maxScalarBytes
  });
  if (!canon.ok) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}'`, canon.code);
  }
  return evidencePresent(canon.tree);
}
__name(validateNestedOverrides, "validateNestedOverrides");
function validatePatchedDependenciesField(raw, file, entryKey, maxScalarBytes, diagnostics) {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const out = /* @__PURE__ */ Object.create(null);
  for (const key of keys) {
    if (!isValidPolicyString(key, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (!isValidPolicyString(val, maxScalarBytes)) {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected non-empty string path values`
      );
    }
    out[key] = {
      key,
      path: evidencePresent(val),
      hash: evidenceAbsent()
    };
  }
  return evidencePresent(out);
}
__name(validatePatchedDependenciesField, "validatePatchedDependenciesField");
function validatePnpmWorkspaceField(field, raw, file, limits, diagnostics) {
  switch (field) {
    case "allowBuilds":
      return validateAllowBuildsField(raw, file, field, limits.maxScalarBytes, diagnostics);
    case "onlyBuiltDependencies":
    case "ignoredBuiltDependencies":
    case "trustPolicyExclude":
      return validateStringArrayField(raw, file, field, limits.maxScalarBytes, diagnostics);
    case "dangerouslyAllowAllBuilds":
      if (typeof raw !== "boolean") {
        return failField(diagnostics, file, field, `Invalid policy field '${field}': expected boolean`);
      }
      return evidencePresent(raw);
    case "trustPolicy": {
      if (typeof raw !== "string" || hasControlChars(raw) || !checkScalarBytes(raw, limits.maxScalarBytes).ok) {
        return failField(
          diagnostics,
          file,
          field,
          `Invalid policy field '${field}': expected non-empty string`
        );
      }
      const trimmed = raw.trim();
      if (trimmed.length === 0) {
        return failField(
          diagnostics,
          file,
          field,
          `Invalid policy field '${field}': expected non-empty string`
        );
      }
      return evidencePresent(trimmed);
    }
    case "minimumReleaseAge":
      if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
        return failField(
          diagnostics,
          file,
          field,
          `Invalid policy field '${field}': expected non-negative finite number`
        );
      }
      return evidencePresent(Object.is(raw, -0) ? 0 : raw);
    case "overrides":
      return validateFlatStringMapOverrides(raw, file, field, limits, diagnostics);
    case "patchedDependencies":
      return validatePatchedDependenciesField(raw, file, field, limits.maxScalarBytes, diagnostics);
  }
}
__name(validatePnpmWorkspaceField, "validatePnpmWorkspaceField");
function isEmptyOrCommentOnlyYaml(text) {
  const lines = text.split(/\r\n|\n/);
  let seenDocStart = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = trimAsciiSpaces(lines[i]);
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue;
    }
    if (!seenDocStart && (trimmed.startsWith("%YAML") || trimmed.startsWith("%TAG"))) {
      const kwLen = trimmed.startsWith("%YAML") ? 5 : 4;
      const next = trimmed.charCodeAt(kwLen);
      if (next === 32 || next === 9) {
        continue;
      }
    }
    if (trimmed === "---") {
      seenDocStart = true;
      continue;
    }
    if (trimmed === "...") {
      continue;
    }
    if (trimmed.startsWith("---") || trimmed.startsWith("...")) {
      const next = trimmed.charCodeAt(3);
      if (next === 32 || next === 9) {
        const rest = trimAsciiSpaces(trimmed.slice(3));
        if (rest.length === 0 || rest.startsWith("#")) {
          if (trimmed.startsWith("---")) seenDocStart = true;
          continue;
        }
      }
    }
    return false;
  }
  return true;
}
__name(isEmptyOrCommentOnlyYaml, "isEmptyOrCommentOnlyYaml");
function parsePnpmWorkspaceDoc(text, file, options) {
  const res = parseSafeYaml(text, file, options);
  if (!res.ok) {
    return { ok: false, diagnostic: res.diagnostic };
  }
  if (res.value === null) {
    if (!isEmptyOrCommentOnlyYaml(text)) {
      return {
        ok: false,
        diagnostic: makeDiagnostic(
          "POLICY_INVALID_DOCUMENT",
          file,
          null,
          "pnpm-workspace.yaml root must be a YAML mapping"
        )
      };
    }
    return { ok: true, root: /* @__PURE__ */ Object.create(null) };
  }
  if (!isSafeObject(res.value)) {
    return {
      ok: false,
      diagnostic: makeDiagnostic(
        "POLICY_INVALID_DOCUMENT",
        file,
        null,
        "pnpm-workspace.yaml root must be a YAML mapping"
      )
    };
  }
  return { ok: true, root: res.value };
}
__name(parsePnpmWorkspaceDoc, "parsePnpmWorkspaceDoc");
function parsePackageJsonDoc(text, file, options) {
  const res = parseSafeJson(text, file, options);
  if (!res.ok) {
    return { ok: false, diagnostic: res.diagnostic };
  }
  if (!isSafeObject(res.value)) {
    return {
      ok: false,
      diagnostic: makeDiagnostic(
        "POLICY_INVALID_DOCUMENT",
        file,
        null,
        "package.json root must be a JSON object"
      )
    };
  }
  return { ok: true, root: res.value };
}
__name(parsePackageJsonDoc, "parsePackageJsonDoc");
function normalizeNpmrcPair(file, baseText, headText, options) {
  if (baseText === null && headText === null) {
    return {
      file,
      format: "npmrc",
      changeKind: "baseline",
      base: createEmptyNpmrcSnapshot(),
      head: createEmptyNpmrcSnapshot(),
      diagnostics: [makeDiagnostic("POLICY_EMPTY_PAIR", file, null, "Policy file pair is empty")]
    };
  }
  const changeKind = baseText === null ? "baseline" : headText === null ? "deleted" : "diff";
  const diagnostics = [];
  const base = baseText === null ? createEmptyNpmrcSnapshot() : parseNpmrcText(baseText, file, options, diagnostics);
  const head = headText === null ? createEmptyNpmrcSnapshot() : parseNpmrcText(headText, file, options, diagnostics);
  return {
    file,
    format: "npmrc",
    changeKind,
    base,
    head,
    diagnostics: sortDiagnostics(diagnostics)
  };
}
__name(normalizeNpmrcPair, "normalizeNpmrcPair");
function normalizePnpmWorkspacePair(file, baseText, headText, options) {
  if (baseText === null && headText === null) {
    return {
      file,
      format: "pnpm-workspace",
      changeKind: "baseline",
      base: createEmptyPnpmWorkspaceSnapshot(),
      head: createEmptyPnpmWorkspaceSnapshot(),
      diagnostics: [makeDiagnostic("POLICY_EMPTY_PAIR", file, null, "Policy file pair is empty")]
    };
  }
  const changeKind = baseText === null ? "baseline" : headText === null ? "deleted" : "diff";
  const diagnostics = [];
  const resolved = resolvePolicyLimits(options, file);
  if (!resolved.ok) {
    diagnostics.push(resolved.diagnostic);
    const unknown = createUnknownPnpmWorkspaceSnapshot(
      resolved.diagnostic.message,
      resolved.diagnostic.code
    );
    return {
      file,
      format: "pnpm-workspace",
      changeKind,
      base: baseText === null ? createEmptyPnpmWorkspaceSnapshot() : unknown,
      head: headText === null ? createEmptyPnpmWorkspaceSnapshot() : unknown,
      diagnostics: sortDiagnostics(diagnostics)
    };
  }
  const { limits } = resolved;
  const baseDoc = baseText === null ? null : parsePnpmWorkspaceDoc(baseText, file, options);
  const headDoc = headText === null ? null : parsePnpmWorkspaceDoc(headText, file, options);
  if (baseDoc !== null && !baseDoc.ok) diagnostics.push(baseDoc.diagnostic);
  if (headDoc !== null && !headDoc.ok) diagnostics.push(headDoc.diagnostic);
  const baseOut = baseDoc === null ? createEmptyPnpmWorkspaceSnapshot() : !baseDoc.ok ? createUnknownPnpmWorkspaceSnapshot(baseDoc.diagnostic.message, baseDoc.diagnostic.code) : createEmptyPnpmWorkspaceSnapshot();
  const headOut = headDoc === null ? createEmptyPnpmWorkspaceSnapshot() : !headDoc.ok ? createUnknownPnpmWorkspaceSnapshot(headDoc.diagnostic.message, headDoc.diagnostic.code) : createEmptyPnpmWorkspaceSnapshot();
  const bothValid = baseDoc !== null && baseDoc.ok && headDoc !== null && headDoc.ok;
  const baseMutable = baseOut;
  const headMutable = headOut;
  for (const field of PNPM_WORKSPACE_FIELDS) {
    const baseHas = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, field);
    const headHas = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, field);
    if (bothValid && (!baseHas && !headHas || baseHas && headHas && structuralDeepEqual3(baseDoc.root[field], headDoc.root[field]))) {
      continue;
    }
    if (baseDoc !== null && baseDoc.ok && baseHas) {
      baseMutable[field] = validatePnpmWorkspaceField(
        field,
        baseDoc.root[field],
        file,
        limits,
        diagnostics
      );
    }
    if (headDoc !== null && headDoc.ok && headHas) {
      headMutable[field] = validatePnpmWorkspaceField(
        field,
        headDoc.root[field],
        file,
        limits,
        diagnostics
      );
    }
  }
  return {
    file,
    format: "pnpm-workspace",
    changeKind,
    base: baseOut,
    head: headOut,
    diagnostics: sortDiagnostics(diagnostics)
  };
}
__name(normalizePnpmWorkspacePair, "normalizePnpmWorkspacePair");
function normalizePackageJsonPair(file, baseText, headText, options) {
  if (baseText === null && headText === null) {
    return {
      file,
      format: "package-json",
      changeKind: "baseline",
      base: createEmptyPackageJsonSnapshot(),
      head: createEmptyPackageJsonSnapshot(),
      diagnostics: [makeDiagnostic("POLICY_EMPTY_PAIR", file, null, "Policy file pair is empty")]
    };
  }
  const changeKind = baseText === null ? "baseline" : headText === null ? "deleted" : "diff";
  const diagnostics = [];
  const resolved = resolvePolicyLimits(options, file);
  if (!resolved.ok) {
    diagnostics.push(resolved.diagnostic);
    const unknown = createUnknownPackageJsonSnapshot(
      resolved.diagnostic.message,
      resolved.diagnostic.code
    );
    return {
      file,
      format: "package-json",
      changeKind,
      base: baseText === null ? createEmptyPackageJsonSnapshot() : unknown,
      head: headText === null ? createEmptyPackageJsonSnapshot() : unknown,
      diagnostics: sortDiagnostics(diagnostics)
    };
  }
  const { limits } = resolved;
  const baseDoc = baseText === null ? null : parsePackageJsonDoc(baseText, file, options);
  const headDoc = headText === null ? null : parsePackageJsonDoc(headText, file, options);
  if (baseDoc !== null && !baseDoc.ok) diagnostics.push(baseDoc.diagnostic);
  if (headDoc !== null && !headDoc.ok) diagnostics.push(headDoc.diagnostic);
  const baseOut = baseDoc === null ? createEmptyPackageJsonSnapshot() : !baseDoc.ok ? createUnknownPackageJsonSnapshot(baseDoc.diagnostic.message, baseDoc.diagnostic.code) : createEmptyPackageJsonSnapshot();
  const headOut = headDoc === null ? createEmptyPackageJsonSnapshot() : !headDoc.ok ? createUnknownPackageJsonSnapshot(headDoc.diagnostic.message, headDoc.diagnostic.code) : createEmptyPackageJsonSnapshot();
  const bothValid = baseDoc !== null && baseDoc.ok && headDoc !== null && headDoc.ok;
  let baseAllowScripts = baseOut.allowScripts;
  let headAllowScripts = headOut.allowScripts;
  {
    const baseHas = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, "allowScripts");
    const headHas = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, "allowScripts");
    const unchanged = bothValid && (!baseHas && !headHas || baseHas && headHas && structuralDeepEqual3(baseDoc.root["allowScripts"], headDoc.root["allowScripts"]));
    if (!unchanged) {
      if (baseDoc !== null && baseDoc.ok && baseHas) {
        baseAllowScripts = validateAllowScriptsField(
          baseDoc.root["allowScripts"],
          file,
          "allowScripts",
          limits.maxScalarBytes,
          diagnostics
        );
      }
      if (headDoc !== null && headDoc.ok && headHas) {
        headAllowScripts = validateAllowScriptsField(
          headDoc.root["allowScripts"],
          file,
          "allowScripts",
          limits.maxScalarBytes,
          diagnostics
        );
      }
    }
  }
  let baseOverrides = baseOut.overrides;
  let headOverrides = headOut.overrides;
  {
    const baseHas = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, "overrides");
    const headHas = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, "overrides");
    const unchanged = bothValid && (!baseHas && !headHas || baseHas && headHas && structuralDeepEqual3(baseDoc.root["overrides"], headDoc.root["overrides"]));
    if (!unchanged) {
      if (baseDoc !== null && baseDoc.ok && baseHas) {
        baseOverrides = validateNestedOverrides(
          baseDoc.root["overrides"],
          file,
          "overrides",
          limits,
          diagnostics
        );
      }
      if (headDoc !== null && headDoc.ok && headHas) {
        headOverrides = validateNestedOverrides(
          headDoc.root["overrides"],
          file,
          "overrides",
          limits,
          diagnostics
        );
      }
    }
  }
  let basePnpmOnly = baseOut.pnpmOnlyBuiltDependencies;
  let headPnpmOnly = headOut.pnpmOnlyBuiltDependencies;
  let basePnpmNever = baseOut.pnpmNeverBuiltDependencies;
  let headPnpmNever = headOut.pnpmNeverBuiltDependencies;
  let basePnpmOverrides = baseOut.pnpmOverrides;
  let headPnpmOverrides = headOut.pnpmOverrides;
  let basePnpmPatched = baseOut.pnpmPatchedDependencies;
  let headPnpmPatched = headOut.pnpmPatchedDependencies;
  {
    const baseHasPnpm = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, "pnpm");
    const headHasPnpm = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, "pnpm");
    const pnpmUnchanged = bothValid && (!baseHasPnpm && !headHasPnpm || baseHasPnpm && headHasPnpm && structuralDeepEqual3(baseDoc.root["pnpm"], headDoc.root["pnpm"]));
    if (!pnpmUnchanged) {
      let basePnpmObj = null;
      let headPnpmObj = null;
      if (baseDoc !== null && baseDoc.ok && baseHasPnpm) {
        const raw = baseDoc.root["pnpm"];
        if (isSafeObject(raw)) {
          basePnpmObj = raw;
        } else {
          const msg = "Invalid policy field 'pnpm': expected object";
          diagnostics.push(makeDiagnostic("POLICY_INVALID_FIELD", file, "pnpm", msg));
          basePnpmOnly = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          basePnpmNever = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          basePnpmOverrides = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          basePnpmPatched = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
        }
      }
      if (headDoc !== null && headDoc.ok && headHasPnpm) {
        const raw = headDoc.root["pnpm"];
        if (isSafeObject(raw)) {
          headPnpmObj = raw;
        } else {
          const msg = "Invalid policy field 'pnpm': expected object";
          diagnostics.push(makeDiagnostic("POLICY_INVALID_FIELD", file, "pnpm", msg));
          headPnpmOnly = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          headPnpmNever = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          headPnpmOverrides = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          headPnpmPatched = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
        }
      }
      const bothPnpmSafe = (basePnpmObj !== null || baseDoc !== null && baseDoc.ok && !baseHasPnpm) && (headPnpmObj !== null || headDoc !== null && headDoc.ok && !headHasPnpm);
      const shouldSkipSub = /* @__PURE__ */ __name((subKey) => {
        if (!bothPnpmSafe) return false;
        const bHas = basePnpmObj !== null && Object.hasOwn(basePnpmObj, subKey);
        const hHas = headPnpmObj !== null && Object.hasOwn(headPnpmObj, subKey);
        if (!bHas && !hHas) return true;
        return bHas && hHas && structuralDeepEqual3(basePnpmObj[subKey], headPnpmObj[subKey]);
      }, "shouldSkipSub");
      if (!shouldSkipSub("onlyBuiltDependencies")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "onlyBuiltDependencies")) {
          basePnpmOnly = validateStringArrayField(
            basePnpmObj["onlyBuiltDependencies"],
            file,
            "pnpm.onlyBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "onlyBuiltDependencies")) {
          headPnpmOnly = validateStringArrayField(
            headPnpmObj["onlyBuiltDependencies"],
            file,
            "pnpm.onlyBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics
          );
        }
      }
      if (!shouldSkipSub("neverBuiltDependencies")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "neverBuiltDependencies")) {
          basePnpmNever = validateStringArrayField(
            basePnpmObj["neverBuiltDependencies"],
            file,
            "pnpm.neverBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "neverBuiltDependencies")) {
          headPnpmNever = validateStringArrayField(
            headPnpmObj["neverBuiltDependencies"],
            file,
            "pnpm.neverBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics
          );
        }
      }
      if (!shouldSkipSub("overrides")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "overrides")) {
          basePnpmOverrides = validateFlatStringMapOverrides(
            basePnpmObj["overrides"],
            file,
            "pnpm.overrides",
            limits,
            diagnostics
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "overrides")) {
          headPnpmOverrides = validateFlatStringMapOverrides(
            headPnpmObj["overrides"],
            file,
            "pnpm.overrides",
            limits,
            diagnostics
          );
        }
      }
      if (!shouldSkipSub("patchedDependencies")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "patchedDependencies")) {
          basePnpmPatched = validatePatchedDependenciesField(
            basePnpmObj["patchedDependencies"],
            file,
            "pnpm.patchedDependencies",
            limits.maxScalarBytes,
            diagnostics
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "patchedDependencies")) {
          headPnpmPatched = validatePatchedDependenciesField(
            headPnpmObj["patchedDependencies"],
            file,
            "pnpm.patchedDependencies",
            limits.maxScalarBytes,
            diagnostics
          );
        }
      }
    }
  }
  return {
    file,
    format: "package-json",
    changeKind,
    base: {
      allowScripts: baseAllowScripts,
      overrides: baseOverrides,
      pnpmOnlyBuiltDependencies: basePnpmOnly,
      pnpmNeverBuiltDependencies: basePnpmNever,
      pnpmOverrides: basePnpmOverrides,
      pnpmPatchedDependencies: basePnpmPatched
    },
    head: {
      allowScripts: headAllowScripts,
      overrides: headOverrides,
      pnpmOnlyBuiltDependencies: headPnpmOnly,
      pnpmNeverBuiltDependencies: headPnpmNever,
      pnpmOverrides: headPnpmOverrides,
      pnpmPatchedDependencies: headPnpmPatched
    },
    diagnostics: sortDiagnostics(diagnostics)
  };
}
__name(normalizePackageJsonPair, "normalizePackageJsonPair");
function normalizePolicyPair(file, format, baseText, headText, options) {
  switch (format) {
    case "npmrc":
      return normalizeNpmrcPair(file, baseText, headText, options);
    case "pnpm-workspace":
      return normalizePnpmWorkspacePair(file, baseText, headText, options);
    case "package-json":
      return normalizePackageJsonPair(file, baseText, headText, options);
  }
}
__name(normalizePolicyPair, "normalizePolicyPair");

// src/core/diff.ts
var UNKNOWN_EVIDENCE_MESSAGE = "Unknown evidence encountered during diff analysis";
var AMBIGUOUS_SWAP_MESSAGE = "Ambiguous security attribute or integrity change detected across multiple package entries";
var LINE_KEY_RE = /^line:\d+$/;
var NPMRC_AMBIG_IGNORE_RE = /^Ambiguous casing for ignore-scripts key on line \d+$/;
var NPMRC_AMBIG_REGISTRY_RE = /^Ambiguous casing for registry key on line \d+$/;
var NPMRC_KEY_INTERP_RE = /^Environment interpolation is not allowed in \.npmrc key on line \d+$/;
var NPMRC_WHOLE_FILE_PATTERNS = Object.freeze({
  LIMIT_SCALAR_TOO_LARGE: /^Line \d+ exceeds maximum allowed byte size$/,
  NPMRC_UNSUPPORTED_SECTION: /^Unsupported INI section header on line \d+$/,
  NPMRC_SYNTAX_ERROR: /^Malformed quoted key on line \d+$/
});
var NPMRC_SCOPED_PATTERNS = Object.freeze({
  NPMRC_INVALID_VALUE: /^Missing value for scoped registry on line \d+$/,
  NPMRC_INVALID_KEY: /^Invalid scoped registry key on line \d+$/,
  NPMRC_DUPLICATE_KEY: /^Duplicate scoped registry key on line \d+$/,
  NPMRC_ENV_INTERPOLATION: /^Environment interpolation is not allowed in scoped registry value on line \d+$/,
  NPMRC_INVALID_REGISTRY_URL: /^Invalid URL for scoped registry on line \d+$/
});
var MAX_MATCH_WORK = 25e4;
var MAX_REWEIGHT_ITERS = 12;
var MAX_EXACT_DFS_TYPES = 16;
var MAX_PENALTY_WEIGHT = 1e9;
function appendAll(target, source) {
  for (let i = 0; i < source.length; i += 1) {
    target.push(source[i]);
  }
}
__name(appendAll, "appendAll");
function encodeTupleParts(parts) {
  return parts.map((p) => `${p.length}:${p}`).join("|");
}
__name(encodeTupleParts, "encodeTupleParts");
function compareNullablePresence(a, b) {
  if (a === null) return b === null ? 0 : -1;
  return b === null ? 1 : 0;
}
__name(compareNullablePresence, "compareNullablePresence");
function compareDiagnostics3(a, b) {
  return DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] || compareCodePoint(a.code, b.code) || compareCodePoint(a.file ?? "", b.file ?? "") || compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") || compareCodePoint(a.message, b.message) || compareNullablePresence(a.file, b.file) || compareNullablePresence(a.entryKey, b.entryKey);
}
__name(compareDiagnostics3, "compareDiagnostics");
function fileEntryCodeKey(file, entryKey, code) {
  return encodeTupleParts([file, entryKey === null ? "n" : `k:${entryKey}`, code]);
}
__name(fileEntryCodeKey, "fileEntryCodeKey");
function fileCodeKey(file, code) {
  return encodeTupleParts([file, code]);
}
__name(fileCodeKey, "fileCodeKey");
function npmrcHintKey(file, code, hint) {
  return encodeTupleParts([file, code, hint]);
}
__name(npmrcHintKey, "npmrcHintKey");
function isNpmrcWholeFileLineCode(code) {
  return code === "LIMIT_SCALAR_TOO_LARGE" || code === "NPMRC_UNSUPPORTED_SECTION" || code === "NPMRC_SYNTAX_ERROR";
}
__name(isNpmrcWholeFileLineCode, "isNpmrcWholeFileLineCode");
var DiagnosticIndex = class {
  static {
    __name(this, "DiagnosticIndex");
  }
  byFileEntryCode = /* @__PURE__ */ new Set();
  byFileLineCode = /* @__PURE__ */ new Set();
  npmrcLineHints = /* @__PURE__ */ new Set();
  pnpmOverridesEntryFiles = /* @__PURE__ */ new Set();
  add(d) {
    if (d.level !== "error" || d.file === null) return;
    this.byFileEntryCode.add(fileEntryCodeKey(d.file, d.entryKey, d.code));
    if (d.code === "PNPM_INVALID_OVERRIDES" && d.entryKey !== null && d.message === "pnpm overrides entries must be non-empty strings") {
      this.pnpmOverridesEntryFiles.add(d.file);
    }
    if (d.entryKey !== null && LINE_KEY_RE.test(d.entryKey)) {
      const wholeRe = Object.hasOwn(NPMRC_WHOLE_FILE_PATTERNS, d.code) ? NPMRC_WHOLE_FILE_PATTERNS[d.code] : void 0;
      if (wholeRe !== void 0 && wholeRe.test(d.message)) {
        this.byFileLineCode.add(fileCodeKey(d.file, d.code));
      }
      if (d.code === "NPMRC_AMBIGUOUS_KEY_CASING") {
        if (NPMRC_AMBIG_IGNORE_RE.test(d.message)) {
          this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, "ignore-scripts"));
        } else if (NPMRC_AMBIG_REGISTRY_RE.test(d.message)) {
          this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, "registry"));
        }
      } else if (d.code === "NPMRC_ENV_INTERPOLATION" && NPMRC_KEY_INTERP_RE.test(d.message)) {
        this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, ".npmrc key"));
      }
      const scopedRe = Object.hasOwn(NPMRC_SCOPED_PATTERNS, d.code) ? NPMRC_SCOPED_PATTERNS[d.code] : void 0;
      if (scopedRe !== void 0 && scopedRe.test(d.message)) {
        this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, "scoped registry"));
      }
    }
  }
  hasFileEntryCode(file, entryKey, code) {
    return this.byFileEntryCode.has(fileEntryCodeKey(file, entryKey, code));
  }
  hasFileLineCode(file, code) {
    return this.byFileLineCode.has(fileCodeKey(file, code));
  }
  hasNpmrcLineHint(file, code, hint) {
    return this.npmrcLineHints.has(npmrcHintKey(file, code, hint));
  }
  hasPnpmOverridesEntryError(file) {
    return this.pnpmOverridesEntryFiles.has(file);
  }
};
function normalizeUnknownCode(code) {
  return code ?? "DIFF_UNKNOWN_EVIDENCE";
}
__name(normalizeUnknownCode, "normalizeUnknownCode");
function emitUnknownOnce(diagnostics, emittedExact, file, entryKey, code) {
  const exactKey = fileEntryCodeKey(file, entryKey, code);
  if (emittedExact.has(exactKey)) return;
  emittedExact.add(exactKey);
  diagnostics.push({
    level: "error",
    code,
    file,
    entryKey,
    message: UNKNOWN_EVIDENCE_MESSAGE
  });
}
__name(emitUnknownOnce, "emitUnknownOnce");
function emitUnknownPackageIfMissing(diagnostics, existingIndex, emittedExact, file, locator, code) {
  if (existingIndex.hasFileEntryCode(file, locator, code)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, locator, code);
}
__name(emitUnknownPackageIfMissing, "emitUnknownPackageIfMissing");
function emitUnknownEntryExactIfMissing(diagnostics, existingIndex, emittedExact, file, entryKey, rawCode) {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, entryKey, code)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, entryKey, code);
}
__name(emitUnknownEntryExactIfMissing, "emitUnknownEntryExactIfMissing");
function emitUnknownLockOverridesIfMissing(diagnostics, existingIndex, emittedExact, file, rawCode) {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, null, code)) return;
  if (code === "PNPM_INVALID_OVERRIDES" && existingIndex.hasPnpmOverridesEntryError(file)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, null, code);
}
__name(emitUnknownLockOverridesIfMissing, "emitUnknownLockOverridesIfMissing");
function emitUnknownNpmrcFieldIfMissing(diagnostics, existingIndex, emittedExact, file, fieldKey, rawCode) {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, fieldKey, code)) return;
  if (existingIndex.hasFileEntryCode(file, null, code)) return;
  if (fieldKey === "scopedRegistries") {
    if (isNpmrcWholeFileLineCode(code) && existingIndex.hasFileLineCode(file, code)) return;
    if (code === "NPMRC_ENV_INTERPOLATION" && existingIndex.hasNpmrcLineHint(file, code, ".npmrc key")) {
      return;
    }
    if (existingIndex.hasNpmrcLineHint(file, code, "scoped registry")) return;
  } else {
    if (isNpmrcWholeFileLineCode(code) && existingIndex.hasFileLineCode(file, code)) return;
    if (code === "NPMRC_AMBIGUOUS_KEY_CASING" && existingIndex.hasNpmrcLineHint(file, code, fieldKey)) {
      return;
    }
    if (code === "NPMRC_ENV_INTERPOLATION" && existingIndex.hasNpmrcLineHint(file, code, ".npmrc key")) {
      return;
    }
  }
  emitUnknownOnce(diagnostics, emittedExact, file, fieldKey, code);
}
__name(emitUnknownNpmrcFieldIfMissing, "emitUnknownNpmrcFieldIfMissing");
function emitUnknownPolicyFieldIfMissing(diagnostics, existingIndex, emittedExact, file, fieldKey, rawCode, isPnpmSubfield = false) {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, fieldKey, code)) return;
  if (existingIndex.hasFileEntryCode(file, null, code)) return;
  if (isPnpmSubfield && existingIndex.hasFileEntryCode(file, "pnpm", code)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, fieldKey, code);
}
__name(emitUnknownPolicyFieldIfMissing, "emitUnknownPolicyFieldIfMissing");
function hasUnknownInPackage(entry) {
  if (entry.effectiveName.status === "unknown" || entry.explicitName.status === "unknown" || entry.derivedName.status === "unknown" || entry.version.status === "unknown" || entry.sourceKind.status === "unknown" || entry.resolvedUrl.status === "unknown" || entry.localPath.status === "unknown" || entry.integrity.status === "unknown" || entry.hasInstallScript.status === "unknown" || entry.prepare.status === "unknown" || entry.bin.status === "unknown" || entry.hasBin.status === "unknown" || entry.inBundle.status === "unknown" || entry.patched.status === "unknown" || entry.isLink.status === "unknown" || entry.gitHosted.status === "unknown") {
    return true;
  }
  return entry.localPath.status === "present" && entry.localPath.value.kind === "unknown";
}
__name(hasUnknownInPackage, "hasUnknownInPackage");
function collectUnknownCodesInPackage(entry) {
  const codes = /* @__PURE__ */ new Set();
  const fields = [
    entry.effectiveName,
    entry.explicitName,
    entry.derivedName,
    entry.version,
    entry.sourceKind,
    entry.resolvedUrl,
    entry.localPath,
    entry.integrity,
    entry.hasInstallScript,
    entry.prepare,
    entry.bin,
    entry.hasBin,
    entry.inBundle,
    entry.patched,
    entry.isLink,
    entry.gitHosted
  ];
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    if (field.status === "unknown") {
      codes.add(normalizeUnknownCode(field.code));
    }
  }
  if (entry.localPath.status === "present" && entry.localPath.value.kind === "unknown") {
    codes.add(normalizeUnknownCode(entry.localPath.value.code));
  }
  if (codes.size === 0) return [];
  return [...codes].sort(compareCodePoint);
}
__name(collectUnknownCodesInPackage, "collectUnknownCodesInPackage");
function collectUnknownCodesInSnapshot(entry) {
  const codes = /* @__PURE__ */ new Set();
  if (entry.patched.status === "unknown") {
    codes.add(normalizeUnknownCode(entry.patched.code));
  }
  if (entry.optional.status === "unknown") {
    codes.add(normalizeUnknownCode(entry.optional.code));
  }
  if (codes.size === 0) return [];
  return [...codes].sort(compareCodePoint);
}
__name(collectUnknownCodesInSnapshot, "collectUnknownCodesInSnapshot");
function propagateLockPatchedDepsUnknown(diagnostics, existingIndex, emittedExact, file, ev) {
  if (ev.status === "unknown") {
    emitUnknownEntryExactIfMissing(diagnostics, existingIndex, emittedExact, file, null, ev.code);
    return;
  }
  if (ev.status !== "present") return;
  const keys = Object.keys(ev.value).sort(compareCodePoint);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const entry = Object.hasOwn(ev.value, key) ? ev.value[key] : void 0;
    if (entry === void 0) continue;
    if (entry.path.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.path.code
      );
    }
    if (entry.hash.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.hash.code
      );
    }
  }
}
__name(propagateLockPatchedDepsUnknown, "propagateLockPatchedDepsUnknown");
function propagatePolicyPatchedDepsUnknown(diagnostics, existingIndex, emittedExact, file, fieldKey, ev, isPnpmSubfield) {
  if (ev.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      file,
      fieldKey,
      ev.code,
      isPnpmSubfield
    );
    return;
  }
  if (ev.status !== "present") return;
  const keys = Object.keys(ev.value).sort(compareCodePoint);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const entry = Object.hasOwn(ev.value, key) ? ev.value[key] : void 0;
    if (entry === void 0) continue;
    if (entry.path.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.path.code
      );
    }
    if (entry.hash.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.hash.code
      );
    }
  }
}
__name(propagatePolicyPatchedDepsUnknown, "propagatePolicyPatchedDepsUnknown");
function propagatePolicySideUnknown(diagnostics, existingIndex, emittedExact, policy, side) {
  if (policy.format === "npmrc") {
    const snap2 = policy[side];
    if (snap2.ignoreScripts.status === "unknown") {
      emitUnknownNpmrcFieldIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        policy.file,
        "ignore-scripts",
        snap2.ignoreScripts.code
      );
    }
    if (snap2.defaultRegistry.status === "unknown") {
      emitUnknownNpmrcFieldIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        policy.file,
        "registry",
        snap2.defaultRegistry.code
      );
    }
    if (snap2.scopedRegistries.status === "unknown") {
      emitUnknownNpmrcFieldIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        policy.file,
        "scopedRegistries",
        snap2.scopedRegistries.code
      );
    }
    return;
  }
  if (policy.format === "pnpm-workspace") {
    const snap2 = policy[side];
    const fields = [
      ["allowBuilds", snap2.allowBuilds],
      ["onlyBuiltDependencies", snap2.onlyBuiltDependencies],
      ["ignoredBuiltDependencies", snap2.ignoredBuiltDependencies],
      ["dangerouslyAllowAllBuilds", snap2.dangerouslyAllowAllBuilds],
      ["trustPolicy", snap2.trustPolicy],
      ["trustPolicyExclude", snap2.trustPolicyExclude],
      ["minimumReleaseAge", snap2.minimumReleaseAge],
      ["overrides", snap2.overrides]
    ];
    for (let i = 0; i < fields.length; i += 1) {
      const [key, ev] = fields[i];
      if (ev.status === "unknown") {
        emitUnknownPolicyFieldIfMissing(
          diagnostics,
          existingIndex,
          emittedExact,
          policy.file,
          key,
          ev.code
        );
      }
    }
    propagatePolicyPatchedDepsUnknown(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "patchedDependencies",
      snap2.patchedDependencies,
      false
    );
    return;
  }
  const snap = policy[side];
  if (snap.allowScripts.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "allowScripts",
      snap.allowScripts.code
    );
  }
  if (snap.overrides.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "overrides",
      snap.overrides.code
    );
  }
  if (snap.pnpmOnlyBuiltDependencies.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "pnpm.onlyBuiltDependencies",
      snap.pnpmOnlyBuiltDependencies.code,
      true
    );
  }
  if (snap.pnpmNeverBuiltDependencies.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "pnpm.neverBuiltDependencies",
      snap.pnpmNeverBuiltDependencies.code,
      true
    );
  }
  if (snap.pnpmOverrides.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "pnpm.overrides",
      snap.pnpmOverrides.code,
      true
    );
  }
  propagatePolicyPatchedDepsUnknown(
    diagnostics,
    existingIndex,
    emittedExact,
    policy.file,
    "pnpm.patchedDependencies",
    snap.pnpmPatchedDependencies,
    true
  );
}
__name(propagatePolicySideUnknown, "propagatePolicySideUnknown");
function encodeEffectiveBool(ev) {
  if (ev.status === "absent") return "false";
  if (ev.status === "present") return ev.value ? "true" : "false";
  return ev.status;
}
__name(encodeEffectiveBool, "encodeEffectiveBool");
var EMPTY_CMDS = [];
function chargeWork(work, units) {
  work.count += units;
  return work.count <= MAX_MATCH_WORK;
}
__name(chargeWork, "chargeWork");
function extractSortedBinCmds(ev) {
  if (ev.status !== "present") return EMPTY_CMDS;
  const rawKeys = Object.keys(ev.value);
  if (rawKeys.length === 0) return EMPTY_CMDS;
  const keys = [];
  for (let i = 0; i < rawKeys.length; i += 1) {
    const k = rawKeys[i];
    if (Object.hasOwn(ev.value, k) && ev.value[k] !== void 0) keys.push(k);
  }
  if (keys.length === 0) return EMPTY_CMDS;
  if (keys.length > 1) keys.sort(compareCodePoint);
  return keys;
}
__name(extractSortedBinCmds, "extractSortedBinCmds");
function encodeEffectiveBin(ev, binCmds) {
  if (ev.status === "absent") return "none";
  if (ev.status === "present") {
    if (binCmds.length === 0) return "none";
    const flat = [];
    for (let i = 0; i < binCmds.length; i += 1) {
      const k = binCmds[i];
      flat.push(k, ev.value[k]);
    }
    return `present:${encodeTupleParts(flat)}`;
  }
  return ev.status;
}
__name(encodeEffectiveBin, "encodeEffectiveBin");
function hasEffectiveBin(entry, binCmds) {
  return entry.hasBin.status === "present" && entry.hasBin.value === true || binCmds.length > 0;
}
__name(hasEffectiveBin, "hasEffectiveBin");
function encodeEffectiveAlias(entry) {
  if (entry.explicitName.status === "present" && entry.derivedName.status === "present") {
    return entry.explicitName.value === entry.derivedName.value ? "none" : `alias:${entry.explicitName.value}`;
  }
  if (entry.explicitName.status === "absent") return "none";
  if (entry.explicitName.status === "present") return `present:${entry.explicitName.value}`;
  return entry.explicitName.status;
}
__name(encodeEffectiveAlias, "encodeEffectiveAlias");
function encodeLocalPathEvidence(ev) {
  if (ev.status !== "present") return ev.status;
  if (ev.value.kind === "within_repo") return `within:${ev.value.normalizedPath}`;
  if (ev.value.kind === "unsafe_escape") return `unsafe:${ev.value.reason}`;
  return "unknown";
}
__name(encodeLocalPathEvidence, "encodeLocalPathEvidence");
function classifyIntegrity(ev) {
  if (ev.status !== "present") return ev.status;
  if (ev.value.length === 0) return "empty";
  let hasSha512 = false;
  let hasOtherStrong = false;
  let hasSha1 = false;
  for (let i = 0; i < ev.value.length; i += 1) {
    const alg = ev.value[i].alg;
    if (alg === "sha512") hasSha512 = true;
    else if (alg === "sha384" || alg === "sha256") hasOtherStrong = true;
    else if (alg === "sha1") hasSha1 = true;
  }
  if (hasSha512) return "has_sha512";
  if (hasOtherStrong) return "other_strong";
  if (hasSha1) return "sha1_only";
  return "empty";
}
__name(classifyIntegrity, "classifyIntegrity");
function integrityClassRank(cls) {
  if (cls === "has_sha512") return 3;
  if (cls === "other_strong") return 2;
  if (cls === "sha1_only") return 1;
  if (cls === "empty" || cls === "absent") return 0;
  return -1;
}
__name(integrityClassRank, "integrityClassRank");
function encodeExactSriSet(ev) {
  if (ev.status !== "present") return ev.status;
  const sorted = ev.value.slice().sort((a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest));
  const parts = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i];
    const prev = sorted[i - 1];
    if (prev !== void 0 && prev.alg === entry.alg && prev.digest === entry.digest) continue;
    parts.push(`${entry.alg}:${entry.digest}`);
  }
  return `present:${encodeTupleParts(parts)}`;
}
__name(encodeExactSriSet, "encodeExactSriSet");
function encodeStrongSriKey(ev) {
  if (ev.status !== "present") return ev.status;
  let hasSha512 = false;
  for (let i = 0; i < ev.value.length; i += 1) {
    if (ev.value[i].alg === "sha512") {
      hasSha512 = true;
      break;
    }
  }
  if (!hasSha512) {
    return `exact:${encodeExactSriSet(ev)}`;
  }
  const strong = ev.value.filter((e) => e.alg === "sha512" || e.alg === "sha384" || e.alg === "sha256").sort((a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest));
  const parts = [];
  for (let i = 0; i < strong.length; i += 1) {
    const cur = strong[i];
    const prev = strong[i - 1];
    if (prev !== void 0 && prev.alg === cur.alg && prev.digest === cur.digest) continue;
    parts.push(`${cur.alg}:${cur.digest}`);
  }
  return `strong:${encodeTupleParts(parts)}`;
}
__name(encodeStrongSriKey, "encodeStrongSriKey");
function checkSriCompatible(r, a, work) {
  if (r.exactSri === a.exactSri) return true;
  if (r.entry.integrity.status !== "present" || a.entry.integrity.status !== "present") {
    return false;
  }
  if (!r.hasSha512 || r.strongSriKey !== a.strongSriKey) return false;
  if (a.sha1Set === null || a.sha1Set.size <= r.sha1Digests.length) return false;
  if (r.sha1Digests.length === 0) return true;
  if (!chargeWork(work, r.sha1Digests.length)) return false;
  for (let i = 0; i < r.sha1Digests.length; i += 1) {
    if (!a.sha1Set.has(r.sha1Digests[i])) return false;
  }
  return true;
}
__name(checkSriCompatible, "checkSriCompatible");
function isNonRegistryTarball(entry) {
  if (entry.sourceKind.status !== "present") return false;
  if (entry.sourceKind.value === "tarball") return true;
  return entry.sourceKind.value === "registry" && entry.resolvedUrl.status === "present" && !entry.resolvedUrl.value.isStandardRegistryTarball;
}
__name(isNonRegistryTarball, "isNonRegistryTarball");
function prepareEntry(entry) {
  const versionKey = entry.version.status === "present" ? `v:${entry.version.value}` : entry.version.status;
  const sourceKind = entry.sourceKind.status === "present" ? `present:${entry.sourceKind.value}` : entry.sourceKind.status;
  const urlScheme = entry.resolvedUrl.status === "present" ? `present:${entry.resolvedUrl.value.scheme}` : entry.resolvedUrl.status;
  const hostPort = entry.resolvedUrl.status === "present" ? `present:${entry.resolvedUrl.value.hostPort}` : entry.resolvedUrl.status;
  const canonicalRepo = entry.resolvedUrl.status === "present" ? `present:${entry.resolvedUrl.value.gitRepoKey ?? "null"}` : entry.resolvedUrl.status;
  const isStandardRegistryTarball = entry.resolvedUrl.status === "present" ? `present:${String(entry.resolvedUrl.value.isStandardRegistryTarball)}` : entry.resolvedUrl.status;
  const registryPkgCheck = entry.resolvedUrl.status === "present" && entry.resolvedUrl.value.registryPkg !== null ? entry.effectiveName.status === "present" && entry.resolvedUrl.value.registryPkg === entry.effectiveName.value ? "match" : `mismatch:${entry.resolvedUrl.value.registryPkg}` : "none";
  const pathQuery = entry.resolvedUrl.status === "present" ? `present:${entry.resolvedUrl.value.pathQuery}` : entry.resolvedUrl.status;
  const localPath = encodeLocalPathEvidence(entry.localPath);
  const integrityClass = classifyIntegrity(entry.integrity);
  const integrityRank = integrityClassRank(integrityClass);
  const exactSri = encodeExactSriSet(entry.integrity);
  const strongSriKey = encodeStrongSriKey(entry.integrity);
  const hasSha512 = integrityClass === "has_sha512";
  let sha1Set = null;
  let sha1Digests = EMPTY_CMDS;
  if (entry.integrity.status === "present") {
    for (let i = 0; i < entry.integrity.value.length; i += 1) {
      const sri = entry.integrity.value[i];
      if (sri.alg === "sha1") {
        if (sha1Set === null) sha1Set = /* @__PURE__ */ new Set();
        sha1Set.add(sri.digest);
      }
    }
    if (sha1Set !== null && sha1Set.size > 0) {
      sha1Digests = [...sha1Set];
    }
  }
  const hasInstallScript = encodeEffectiveBool(entry.hasInstallScript);
  const prepare = encodeEffectiveBool(entry.prepare);
  const binCmds = extractSortedBinCmds(entry.bin);
  const binKey = encodeEffectiveBin(entry.bin, binCmds);
  const hasBin = encodeEffectiveBool(entry.hasBin);
  const inBundle = encodeEffectiveBool(entry.inBundle);
  const patched = encodeEffectiveBool(entry.patched);
  const isLink = encodeEffectiveBool(entry.isLink);
  const gitHosted = encodeEffectiveBool(entry.gitHosted);
  const aliasState = encodeEffectiveAlias(entry);
  const baseSecurityTuple = encodeTupleParts([
    hasInstallScript,
    prepare,
    sourceKind,
    urlScheme,
    hostPort,
    canonicalRepo,
    isStandardRegistryTarball,
    registryPkgCheck,
    binKey,
    hasBin,
    integrityClass,
    inBundle,
    patched,
    isLink,
    gitHosted,
    localPath,
    aliasState
  ]);
  const exactFullKey = encodeTupleParts([versionKey, baseSecurityTuple, pathQuery, exactSri]);
  const sameSourceKey = encodeTupleParts([
    sourceKind,
    urlScheme,
    hostPort,
    canonicalRepo,
    isStandardRegistryTarball,
    registryPkgCheck,
    localPath,
    inBundle,
    patched,
    isLink,
    gitHosted,
    aliasState
  ]);
  const switchInvariantKey = encodeTupleParts([inBundle, patched, isLink, aliasState]);
  return {
    entry,
    versionKey,
    sourceKind,
    urlScheme,
    hostPort,
    canonicalRepo,
    isStandardRegistryTarball,
    registryPkgCheck,
    pathQuery,
    localPath,
    integrityClass,
    integrityRank,
    exactSri,
    strongSriKey,
    hasSha512,
    sha1Digests,
    sha1Set,
    hasInstallScript,
    prepare,
    binCmds,
    binKey,
    hasBin,
    inBundle,
    patched,
    isLink,
    gitHosted,
    aliasState,
    baseSecurityTuple,
    exactFullKey,
    sameSourceKey,
    switchInvariantKey
  };
}
__name(prepareEntry, "prepareEntry");
function isIntegrityNonDegraded(r, a) {
  if (r.integrityRank === -1 || a.integrityRank === -1) {
    return r.integrityClass === a.integrityClass;
  }
  return a.integrityRank >= r.integrityRank;
}
__name(isIntegrityNonDegraded, "isIntegrityNonDegraded");
function computeZeroSurplusCmds(binCmds, surplusBinCmd) {
  if (binCmds.length === 0) return EMPTY_CMDS;
  let list = null;
  for (let i = 0; i < binCmds.length; i += 1) {
    const cmd = binCmds[i];
    if ((surplusBinCmd.get(cmd) ?? 0) <= 0) {
      if (list === null) list = [];
      list.push(cmd);
    }
  }
  return list ?? EMPTY_CMDS;
}
__name(computeZeroSurplusCmds, "computeZeroSurplusCmds");
function checkBinTransition(r, a, aZeroSurplusCmds, budget, work) {
  if (r.binKey === a.binKey) {
    return { ok: true, binFromNone: false, addedCmdCount: 0 };
  }
  const rEmpty = r.entry.bin.status === "absent" || r.entry.bin.status === "present" && r.binCmds.length === 0;
  if (rEmpty && a.entry.bin.status === "present" && a.binCmds.length > 0) {
    if (budget.surplusBin > 0 && aZeroSurplusCmds.length === 0) {
      return { ok: true, binFromNone: true, addedCmdCount: a.binCmds.length };
    }
    return { ok: false };
  }
  if (r.entry.bin.status !== "present" || a.entry.bin.status !== "present") {
    return { ok: false };
  }
  if (a.binCmds.length < r.binCmds.length) return { ok: false };
  if (!chargeWork(work, r.binCmds.length)) return { ok: false };
  const rBin = r.entry.bin.value;
  const aBin = a.entry.bin.value;
  for (let i = 0; i < r.binCmds.length; i += 1) {
    const cmd = r.binCmds[i];
    if (!Object.hasOwn(aBin, cmd) || aBin[cmd] !== rBin[cmd]) {
      return { ok: false };
    }
  }
  if (!chargeWork(work, aZeroSurplusCmds.length)) return { ok: false };
  for (let i = 0; i < aZeroSurplusCmds.length; i += 1) {
    if (!Object.hasOwn(rBin, aZeroSurplusCmds[i])) {
      return { ok: false };
    }
  }
  return { ok: true, binFromNone: false, addedCmdCount: a.binCmds.length - r.binCmds.length };
}
__name(checkBinTransition, "checkBinTransition");
function evaluateFlagCosts(r, a, aZeroSurplusCmds, budget, work) {
  let installCost = 0;
  if (r.hasInstallScript !== a.hasInstallScript) {
    if (r.hasInstallScript === "false" && a.hasInstallScript === "true" && budget.surplusInstall > 0) {
      installCost = 1;
    } else {
      return null;
    }
  }
  let prepareCost = 0;
  if (r.prepare !== a.prepare) {
    if (r.prepare === "false" && a.prepare === "true" && budget.surplusPrepare > 0) {
      prepareCost = 1;
    } else {
      return null;
    }
  }
  const binRes = checkBinTransition(r, a, aZeroSurplusCmds, budget, work);
  if (!binRes.ok) return null;
  let hasBinAdded = false;
  if (r.hasBin !== a.hasBin) {
    if (r.hasBin === "false" && a.hasBin === "true") {
      hasBinAdded = true;
    } else {
      return null;
    }
  }
  const binCost = binRes.binFromNone || hasBinAdded ? 1 : 0;
  if (binCost > budget.surplusBin) return null;
  return {
    install: installCost,
    prepare: prepareCost,
    bin: binCost,
    addedCmdCount: binRes.addedCmdCount
  };
}
__name(evaluateFlagCosts, "evaluateFlagCosts");
function consumeFlagCosts(budget, r, a, costs) {
  budget.surplusInstall -= costs.install;
  budget.surplusPrepare -= costs.prepare;
  budget.surplusBin -= costs.bin;
  if (costs.addedCmdCount > 0) {
    const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
    for (let i = 0; i < a.binCmds.length; i += 1) {
      const cmd = a.binCmds[i];
      if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
      budget.surplusBinCmd.set(cmd, (budget.surplusBinCmd.get(cmd) ?? 0) - 1);
    }
  }
}
__name(consumeFlagCosts, "consumeFlagCosts");
function isVersionPairingAllowed(r, a, sharedVersions) {
  if (r.versionKey === a.versionKey) return true;
  return !sharedVersions.has(r.versionKey) && !sharedVersions.has(a.versionKey);
}
__name(isVersionPairingAllowed, "isVersionPairingAllowed");
function classifySourceSwitch(r, a, budget) {
  if (!isVersionPairingAllowed(r, a, budget.sharedVersions)) return "none";
  if (r.switchInvariantKey !== a.switchInvariantKey) return "none";
  if (r.sourceKind === "present:registry" && a.sourceKind === "present:registry" && a.entry.resolvedUrl.status === "present" && a.entry.resolvedUrl.value.scheme === "https" && a.entry.resolvedUrl.value.isStandardRegistryTarball && a.registryPkgCheck === "match" && r.hostPort !== a.hostPort && budget.newHosts.has(a.entry.resolvedUrl.value.hostPort) && r.canonicalRepo === a.canonicalRepo && r.localPath === a.localPath && r.gitHosted === a.gitHosted && isIntegrityNonDegraded(r, a)) {
    return "ld010";
  }
  if (r.sourceKind === "present:registry" && (a.sourceKind === "present:tarball" || a.sourceKind === "present:registry" && r.isStandardRegistryTarball === "present:true" && a.isStandardRegistryTarball === "present:false") && a.entry.resolvedUrl.status === "present" && a.entry.resolvedUrl.value.scheme === "https" && r.localPath === a.localPath && budget.surplusTarball > 0 && isIntegrityNonDegraded(r, a)) {
    return "tarball";
  }
  if (r.sourceKind === "present:registry" && a.sourceKind === "present:git" && budget.surplusGit > 0 && (a.entry.integrity.status === "absent" || isIntegrityNonDegraded(r, a))) {
    return "git";
  }
  if ((r.sourceKind === "present:registry" || r.sourceKind === "present:tarball" || r.sourceKind === "present:git") && a.sourceKind === "present:directory" && a.entry.localPath.status === "present" && a.entry.localPath.value.kind === "within_repo" && budget.surplusDirectory > 0 && (a.entry.integrity.status === "absent" || isIntegrityNonDegraded(r, a))) {
    return "directory";
  }
  if (r.sourceKind !== "present:binary" && a.sourceKind === "present:binary" && budget.surplusBinary > 0 && isIntegrityNonDegraded(r, a)) {
    return "binary";
  }
  return "none";
}
__name(classifySourceSwitch, "classifySourceSwitch");
function evaluateSameSourceEdge(r, a, aZeroSurplusCmds, budget, work) {
  if (!isVersionPairingAllowed(r, a, budget.sharedVersions)) return null;
  if (r.sameSourceKey !== a.sameSourceKey) return null;
  if (r.versionKey === a.versionKey) {
    if (r.pathQuery !== a.pathQuery) return null;
    if (!checkSriCompatible(r, a, work)) return null;
  } else if (!isIntegrityNonDegraded(r, a)) {
    return null;
  }
  const costs = evaluateFlagCosts(r, a, aZeroSurplusCmds, budget, work);
  if (costs === null) return null;
  const scalarCost = (costs.install + costs.prepare + costs.bin + costs.addedCmdCount) * 2;
  return { costs, switchKind: "none", scalarCost };
}
__name(evaluateSameSourceEdge, "evaluateSameSourceEdge");
function evaluateSourceSwitchEdge(r, a, aZeroSurplusCmds, budget, work) {
  const switchKind = classifySourceSwitch(r, a, budget);
  if (switchKind === "none") return null;
  const costs = evaluateFlagCosts(r, a, aZeroSurplusCmds, budget, work);
  if (costs === null) return null;
  const switchBudgetCost = switchKind === "ld010" ? 0 : 1;
  const scalarCost = (costs.install + costs.prepare + costs.bin + costs.addedCmdCount + switchBudgetCost) * 2 + 1;
  return { costs, switchKind, scalarCost };
}
__name(evaluateSourceSwitchEdge, "evaluateSourceSwitchEdge");
function evaluateResidualEdge(r, a, aZeroSurplusCmds, budget, work) {
  return evaluateSameSourceEdge(r, a, aZeroSurplusCmds, budget, work) ?? evaluateSourceSwitchEdge(r, a, aZeroSurplusCmds, budget, work);
}
__name(evaluateResidualEdge, "evaluateResidualEdge");
function consumeEdgeBudget(budget, r, a, meta) {
  consumeFlagCosts(budget, r, a, meta.costs);
  if (meta.switchKind === "tarball") budget.surplusTarball -= 1;
  else if (meta.switchKind === "git") budget.surplusGit -= 1;
  else if (meta.switchKind === "directory") budget.surplusDirectory -= 1;
  else if (meta.switchKind === "binary") budget.surplusBinary -= 1;
}
__name(consumeEdgeBudget, "consumeEdgeBudget");
function pushToBucket(map, key, idx) {
  const list = map.get(key);
  if (list === void 0) map.set(key, [idx]);
  else list.push(idx);
}
__name(pushToBucket, "pushToBucket");
function takeFirstAvailableIndex(list, used) {
  if (list === void 0) return -1;
  while (list.length > 0) {
    const idx = list.pop();
    if (used[idx] !== true) return idx;
  }
  return -1;
}
__name(takeFirstAvailableIndex, "takeFirstAvailableIndex");
function countBinCommands(entries) {
  const counts = /* @__PURE__ */ new Map();
  for (let i = 0; i < entries.length; i += 1) {
    const binCmds = entries[i].binCmds;
    for (let k = 0; k < binCmds.length; k += 1) {
      const cmd = binCmds[k];
      counts.set(cmd, (counts.get(cmd) ?? 0) + 1);
    }
  }
  return counts;
}
__name(countBinCommands, "countBinCommands");
function collapseByExactKey(entries) {
  const map = /* @__PURE__ */ new Map();
  for (let i = 0; i < entries.length; i += 1) {
    const p = entries[i];
    const existing = map.get(p.exactFullKey);
    if (existing === void 0) {
      map.set(p.exactFullKey, { entry: p, count: 1 });
    } else {
      existing.count += 1;
    }
  }
  const keys = [...map.keys()].sort(compareCodePoint);
  const out = [];
  for (let i = 0; i < keys.length; i += 1) {
    out.push(map.get(keys[i]));
  }
  return out;
}
__name(collapseByExactKey, "collapseByExactKey");
function collapseRemTypesWithResidual(allRemPrep, remRes) {
  const resCounts = /* @__PURE__ */ new Map();
  for (let i = 0; i < remRes.length; i += 1) {
    const key = remRes[i].exactFullKey;
    resCounts.set(key, (resCounts.get(key) ?? 0) + 1);
  }
  const map = /* @__PURE__ */ new Map();
  for (let i = 0; i < allRemPrep.length; i += 1) {
    const p = allRemPrep[i];
    if (!map.has(p.exactFullKey)) map.set(p.exactFullKey, p);
  }
  const keys = [...map.keys()].sort(compareCodePoint);
  const out = [];
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    out.push({ entry: map.get(key), baseCap: resCounts.get(key) ?? 0 });
  }
  return out;
}
__name(collapseRemTypesWithResidual, "collapseRemTypesWithResidual");
var MinHeap = class {
  static {
    __name(this, "MinHeap");
  }
  nodes = [];
  dists = [];
  get size() {
    return this.nodes.length;
  }
  push(node, dist) {
    let idx = this.nodes.length;
    this.nodes.push(node);
    this.dists.push(dist);
    while (idx > 0) {
      const parent = idx - 1 >> 1;
      if (this.dists[parent] <= this.dists[idx]) break;
      const tmpN = this.nodes[parent];
      const tmpD = this.dists[parent];
      this.nodes[parent] = this.nodes[idx];
      this.dists[parent] = this.dists[idx];
      this.nodes[idx] = tmpN;
      this.dists[idx] = tmpD;
      idx = parent;
    }
  }
  pop() {
    const node = this.nodes[0];
    const dist = this.dists[0];
    const lastN = this.nodes.pop();
    const lastD = this.dists.pop();
    if (this.nodes.length > 0) {
      this.nodes[0] = lastN;
      this.dists[0] = lastD;
      let idx = 0;
      const len = this.nodes.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && this.dists[left] < this.dists[smallest]) smallest = left;
        if (right < len && this.dists[right] < this.dists[smallest]) smallest = right;
        if (smallest === idx) break;
        const tmpN = this.nodes[idx];
        const tmpD = this.dists[idx];
        this.nodes[idx] = this.nodes[smallest];
        this.dists[idx] = this.dists[smallest];
        this.nodes[smallest] = tmpN;
        this.dists[smallest] = tmpD;
        idx = smallest;
      }
    }
    return { node, dist };
  }
};
function addFlowEdge(adj, from, to, cap, cost, origEdge) {
  const fwd = { to, rev: adj[to].length, cap, cost, origEdge };
  const rev = { to: from, rev: adj[from].length, cap: 0, cost: -cost, origEdge: null };
  adj[from].push(fwd);
  adj[to].push(rev);
}
__name(addFlowEdge, "addFlowEdge");
function createInitialWeights() {
  return {
    install: 2,
    prepare: 2,
    bin: 2,
    tarball: 2,
    git: 2,
    directory: 2,
    binary: 2,
    cmdExtra: /* @__PURE__ */ new Map()
  };
}
__name(createInitialWeights, "createInitialWeights");
function computeWeightedEdgeCost(r, a, meta, weights, work) {
  let cost = meta.costs.install * weights.install + meta.costs.prepare * weights.prepare + meta.costs.bin * weights.bin + meta.costs.addedCmdCount * 2;
  if (meta.switchKind === "tarball") cost += weights.tarball;
  else if (meta.switchKind === "git") cost += weights.git;
  else if (meta.switchKind === "directory") cost += weights.directory;
  else if (meta.switchKind === "binary") cost += weights.binary;
  if (meta.switchKind !== "none") cost += 1;
  if (meta.costs.addedCmdCount > 0 && weights.cmdExtra.size > 0 && a.entry.bin.status === "present") {
    const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
    const aBin = a.entry.bin.value;
    if (a.binCmds.length <= weights.cmdExtra.size) {
      if (!chargeWork(work, a.binCmds.length)) return -1;
      for (let i = 0; i < a.binCmds.length; i += 1) {
        const cmd = a.binCmds[i];
        if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
        cost += weights.cmdExtra.get(cmd) ?? 0;
      }
    } else {
      if (!chargeWork(work, weights.cmdExtra.size)) return -1;
      for (const [cmd, extra] of weights.cmdExtra) {
        if (Object.hasOwn(aBin, cmd) && aBin[cmd] !== void 0) {
          if (rBin === null || r.binCmds.length === 0 || !Object.hasOwn(rBin, cmd)) {
            cost += extra;
          }
        }
      }
    }
  }
  return cost;
}
__name(computeWeightedEdgeCost, "computeWeightedEdgeCost");
function inspectAssignedBudget(assigned, budget, work) {
  let usedInstall = 0;
  let usedPrepare = 0;
  let usedBin = 0;
  let usedTarball = 0;
  let usedGit = 0;
  let usedDirectory = 0;
  let usedBinary = 0;
  const usedCmd = /* @__PURE__ */ new Map();
  for (let i = 0; i < assigned.length; i += 1) {
    const { r, a, meta, flow } = assigned[i];
    if (flow <= 0) continue;
    usedInstall += meta.costs.install * flow;
    usedPrepare += meta.costs.prepare * flow;
    usedBin += meta.costs.bin * flow;
    if (meta.switchKind === "tarball") usedTarball += flow;
    else if (meta.switchKind === "git") usedGit += flow;
    else if (meta.switchKind === "directory") usedDirectory += flow;
    else if (meta.switchKind === "binary") usedBinary += flow;
    if (meta.costs.addedCmdCount > 0) {
      if (!chargeWork(work, a.binCmds.length)) {
        return {
          ok: false,
          workExceeded: true,
          install: 0,
          prepare: 0,
          bin: 0,
          tarball: 0,
          git: 0,
          directory: 0,
          binary: 0,
          cmds: []
        };
      }
      const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
      for (let c = 0; c < a.binCmds.length; c += 1) {
        const cmd = a.binCmds[c];
        if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
        usedCmd.set(cmd, (usedCmd.get(cmd) ?? 0) + flow);
      }
    }
  }
  const install = Math.max(0, usedInstall - budget.surplusInstall);
  const prepare = Math.max(0, usedPrepare - budget.surplusPrepare);
  const bin = Math.max(0, usedBin - budget.surplusBin);
  const tarball = Math.max(0, usedTarball - budget.surplusTarball);
  const git = Math.max(0, usedGit - budget.surplusGit);
  const directory = Math.max(0, usedDirectory - budget.surplusDirectory);
  const binary = Math.max(0, usedBinary - budget.surplusBinary);
  const cmds = [];
  for (const [cmd, used] of usedCmd) {
    const excess = used - (budget.surplusBinCmd.get(cmd) ?? 0);
    if (excess > 0) cmds.push([cmd, excess]);
  }
  const ok = install === 0 && prepare === 0 && bin === 0 && tarball === 0 && git === 0 && directory === 0 && binary === 0 && cmds.length === 0;
  return { ok, workExceeded: false, install, prepare, bin, tarball, git, directory, binary, cmds };
}
__name(inspectAssignedBudget, "inspectAssignedBudget");
function bumpWeight(current, excess, step) {
  return Math.min(MAX_PENALTY_WEIGHT, current + excess * step);
}
__name(bumpWeight, "bumpWeight");
function applyWeightPenalties(weights, violations, iter, maxBaseEdgeCost) {
  const step = Math.max(4, Math.ceil(maxBaseEdgeCost / 2)) * (1 << Math.min(iter, 4));
  if (violations.install > 0) weights.install = bumpWeight(weights.install, violations.install, step);
  if (violations.prepare > 0) weights.prepare = bumpWeight(weights.prepare, violations.prepare, step);
  if (violations.bin > 0) weights.bin = bumpWeight(weights.bin, violations.bin, step);
  if (violations.tarball > 0) weights.tarball = bumpWeight(weights.tarball, violations.tarball, step);
  if (violations.git > 0) weights.git = bumpWeight(weights.git, violations.git, step);
  if (violations.directory > 0) {
    weights.directory = bumpWeight(weights.directory, violations.directory, step);
  }
  if (violations.binary > 0) weights.binary = bumpWeight(weights.binary, violations.binary, step);
  for (let i = 0; i < violations.cmds.length; i += 1) {
    const [cmd, excess] = violations.cmds[i];
    weights.cmdExtra.set(cmd, bumpWeight(weights.cmdExtra.get(cmd) ?? 0, excess, step));
  }
}
__name(applyWeightPenalties, "applyWeightPenalties");
function cloneBudget(budget) {
  return {
    surplusInstall: budget.surplusInstall,
    surplusPrepare: budget.surplusPrepare,
    surplusTarball: budget.surplusTarball,
    surplusGit: budget.surplusGit,
    surplusDirectory: budget.surplusDirectory,
    surplusBinary: budget.surplusBinary,
    surplusBin: budget.surplusBin,
    surplusBinCmd: new Map(budget.surplusBinCmd),
    newHosts: budget.newHosts,
    sharedVersions: budget.sharedVersions
  };
}
__name(cloneBudget, "cloneBudget");
function subtractFlowsFromBudget(budget, flows, work) {
  if (!chargeWork(work, budget.surplusBinCmd.size + flows.length)) return null;
  const remBudget = cloneBudget(budget);
  for (let i = 0; i < flows.length; i += 1) {
    const { r, a, meta, flow } = flows[i];
    if (flow <= 0) continue;
    remBudget.surplusInstall -= meta.costs.install * flow;
    remBudget.surplusPrepare -= meta.costs.prepare * flow;
    remBudget.surplusBin -= meta.costs.bin * flow;
    if (meta.switchKind === "tarball") remBudget.surplusTarball -= flow;
    else if (meta.switchKind === "git") remBudget.surplusGit -= flow;
    else if (meta.switchKind === "directory") remBudget.surplusDirectory -= flow;
    else if (meta.switchKind === "binary") remBudget.surplusBinary -= flow;
    if (remBudget.surplusInstall < 0 || remBudget.surplusPrepare < 0 || remBudget.surplusBin < 0 || remBudget.surplusTarball < 0 || remBudget.surplusGit < 0 || remBudget.surplusDirectory < 0 || remBudget.surplusBinary < 0) {
      return null;
    }
    if (meta.costs.addedCmdCount > 0) {
      const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
      for (let c = 0; c < a.binCmds.length; c += 1) {
        if (!chargeWork(work, 1)) return null;
        const cmd = a.binCmds[c];
        if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
        const next = (remBudget.surplusBinCmd.get(cmd) ?? 0) - flow;
        if (next < 0) return null;
        remBudget.surplusBinCmd.set(cmd, next);
      }
    }
  }
  return remBudget;
}
__name(subtractFlowsFromBudget, "subtractFlowsFromBudget");
function maxFlowForEdge(r, a, meta, availCap, remBudget, work) {
  let limit = availCap;
  if (limit <= 0) return 0;
  if (meta.costs.install === 1 && remBudget.surplusInstall < limit) {
    limit = remBudget.surplusInstall;
  }
  if (meta.costs.prepare === 1 && remBudget.surplusPrepare < limit) {
    limit = remBudget.surplusPrepare;
  }
  if (meta.costs.bin === 1 && remBudget.surplusBin < limit) {
    limit = remBudget.surplusBin;
  }
  if (meta.switchKind === "tarball" && remBudget.surplusTarball < limit) {
    limit = remBudget.surplusTarball;
  } else if (meta.switchKind === "git" && remBudget.surplusGit < limit) {
    limit = remBudget.surplusGit;
  } else if (meta.switchKind === "directory" && remBudget.surplusDirectory < limit) {
    limit = remBudget.surplusDirectory;
  } else if (meta.switchKind === "binary" && remBudget.surplusBinary < limit) {
    limit = remBudget.surplusBinary;
  }
  if (limit <= 0) return 0;
  if (meta.costs.addedCmdCount > 0) {
    const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
    for (let c = 0; c < a.binCmds.length; c += 1) {
      if (!chargeWork(work, 1)) return -1;
      const cmd = a.binCmds[c];
      if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
      const avail = remBudget.surplusBinCmd.get(cmd) ?? 0;
      if (avail < limit) limit = avail;
      if (limit <= 0) return 0;
    }
  }
  return limit;
}
__name(maxFlowForEdge, "maxFlowForEdge");
function solveResidualExactDfs(remTypes, addTypes, addInEdges, activeAddIndices, initialRemCap, initialAddCap, initialClones, budget, work) {
  if (!chargeWork(work, budget.surplusBinCmd.size + initialRemCap.length + activeAddIndices.length)) {
    return false;
  }
  const remCap = initialRemCap.slice();
  const addCap = initialAddCap.slice();
  const remBudget = cloneBudget(budget);
  let clonesLeft = initialClones;
  let remainingAddUnits = 0;
  for (let idx = 0; idx < activeAddIndices.length; idx += 1) {
    remainingAddUnits += addCap[activeAddIndices[idx]];
  }
  const dfs = /* @__PURE__ */ __name(() => {
    if (remainingAddUnits === 0) return clonesLeft === 0;
    if (work.count > MAX_MATCH_WORK) return false;
    let bestA = -1;
    let bestDeg = Infinity;
    let bestNeed = Infinity;
    for (let idx = 0; idx < activeAddIndices.length; idx += 1) {
      const j = activeAddIndices[idx];
      const need = addCap[j];
      if (need <= 0) continue;
      if (!chargeWork(work, 1)) return false;
      const edges = addInEdges[j];
      const a2 = addTypes[j].entry;
      let feasibleCount = 0;
      let totalSupply = 0;
      let allInstall = true;
      let allPrepare = true;
      let allBin = true;
      let allTarball = true;
      let allGit = true;
      let allDirectory = true;
      let allBinary = true;
      for (let e = 0; e < edges.length; e += 1) {
        if (!chargeWork(work, 1)) return false;
        const edge = edges[e];
        const availCap = remCap[edge.rIdx] + clonesLeft;
        if (availCap <= 0) continue;
        const fit = maxFlowForEdge(
          remTypes[edge.rIdx].entry,
          a2,
          edge.meta,
          availCap,
          remBudget,
          work
        );
        if (fit < 0) return false;
        if (fit === 0) continue;
        feasibleCount += 1;
        totalSupply += fit;
        allInstall = allInstall && edge.meta.costs.install === 1;
        allPrepare = allPrepare && edge.meta.costs.prepare === 1;
        allBin = allBin && edge.meta.costs.bin === 1;
        allTarball = allTarball && edge.meta.switchKind === "tarball";
        allGit = allGit && edge.meta.switchKind === "git";
        allDirectory = allDirectory && edge.meta.switchKind === "directory";
        allBinary = allBinary && edge.meta.switchKind === "binary";
      }
      if (feasibleCount === 0 || totalSupply < need) return false;
      if (allInstall && remBudget.surplusInstall < need || allPrepare && remBudget.surplusPrepare < need || allBin && remBudget.surplusBin < need || allTarball && remBudget.surplusTarball < need || allGit && remBudget.surplusGit < need || allDirectory && remBudget.surplusDirectory < need || allBinary && remBudget.surplusBinary < need) {
        return false;
      }
      if (feasibleCount < bestDeg || feasibleCount === bestDeg && need < bestNeed) {
        bestDeg = feasibleCount;
        bestNeed = need;
        bestA = j;
      }
    }
    if (bestA === -1) return false;
    const a = addTypes[bestA].entry;
    const allEdges = addInEdges[bestA];
    const candEdges = [];
    for (let e = 0; e < allEdges.length; e += 1) {
      if (!chargeWork(work, 1)) return false;
      const edge = allEdges[e];
      const availCap = remCap[edge.rIdx] + clonesLeft;
      if (availCap <= 0) continue;
      const fit = maxFlowForEdge(
        remTypes[edge.rIdx].entry,
        a,
        edge.meta,
        availCap,
        remBudget,
        work
      );
      if (fit < 0) return false;
      if (fit > 0) candEdges.push(edge);
    }
    const assignType = /* @__PURE__ */ __name((edgeIdx, needForType) => {
      if (work.count > MAX_MATCH_WORK) return false;
      if (needForType === 0) return dfs();
      if (edgeIdx >= candEdges.length) return false;
      const edge = candEdges[edgeIdx];
      const r = remTypes[edge.rIdx].entry;
      const availCap = remCap[edge.rIdx] + clonesLeft;
      const maxFit = maxFlowForEdge(r, a, edge.meta, availCap, remBudget, work);
      if (maxFit < 0) return false;
      const maxTake = Math.min(needForType, maxFit);
      let suffixCap = 0;
      for (let s = edgeIdx + 1; s < candEdges.length && suffixCap < needForType; s += 1) {
        if (!chargeWork(work, 1)) return false;
        const sEdge = candEdges[s];
        const sFit = maxFlowForEdge(
          remTypes[sEdge.rIdx].entry,
          a,
          sEdge.meta,
          remCap[sEdge.rIdx] + clonesLeft,
          remBudget,
          work
        );
        if (sFit < 0) return false;
        suffixCap += sFit;
      }
      const minK = Math.max(0, needForType - suffixCap);
      if (minK > maxTake) return false;
      for (let k = maxTake; k >= minK; k -= 1) {
        if (!chargeWork(work, 1)) return false;
        if (k === 0) {
          if (assignType(edgeIdx + 1, needForType)) return true;
          if (work.count > MAX_MATCH_WORK) return false;
          continue;
        }
        const primaryUsed = Math.min(k, remCap[edge.rIdx]);
        const clonesUsed = k - primaryUsed;
        remCap[edge.rIdx] = remCap[edge.rIdx] - primaryUsed;
        clonesLeft -= clonesUsed;
        addCap[bestA] = addCap[bestA] - k;
        remainingAddUnits -= k;
        remBudget.surplusInstall -= edge.meta.costs.install * k;
        remBudget.surplusPrepare -= edge.meta.costs.prepare * k;
        remBudget.surplusBin -= edge.meta.costs.bin * k;
        if (edge.meta.switchKind === "tarball") remBudget.surplusTarball -= k;
        else if (edge.meta.switchKind === "git") remBudget.surplusGit -= k;
        else if (edge.meta.switchKind === "directory") remBudget.surplusDirectory -= k;
        else if (edge.meta.switchKind === "binary") remBudget.surplusBinary -= k;
        const decCmds = [];
        let overflowed = false;
        if (edge.meta.costs.addedCmdCount > 0) {
          const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
          for (let c = 0; c < a.binCmds.length; c += 1) {
            if (!chargeWork(work, 1)) {
              overflowed = true;
              break;
            }
            const cmd = a.binCmds[c];
            if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
            remBudget.surplusBinCmd.set(cmd, (remBudget.surplusBinCmd.get(cmd) ?? 0) - k);
            decCmds.push(cmd);
          }
        }
        const ok = !overflowed && assignType(edgeIdx + 1, needForType - k);
        for (let c = 0; c < decCmds.length; c += 1) {
          work.count += 1;
          const cmd = decCmds[c];
          remBudget.surplusBinCmd.set(cmd, (remBudget.surplusBinCmd.get(cmd) ?? 0) + k);
        }
        if (edge.meta.switchKind === "tarball") remBudget.surplusTarball += k;
        else if (edge.meta.switchKind === "git") remBudget.surplusGit += k;
        else if (edge.meta.switchKind === "directory") remBudget.surplusDirectory += k;
        else if (edge.meta.switchKind === "binary") remBudget.surplusBinary += k;
        remBudget.surplusBin += edge.meta.costs.bin * k;
        remBudget.surplusPrepare += edge.meta.costs.prepare * k;
        remBudget.surplusInstall += edge.meta.costs.install * k;
        remainingAddUnits += k;
        addCap[bestA] = addCap[bestA] + k;
        clonesLeft += clonesUsed;
        remCap[edge.rIdx] = remCap[edge.rIdx] + primaryUsed;
        if (ok) return true;
        if (overflowed || work.count > MAX_MATCH_WORK) return false;
      }
      return false;
    }, "assignType");
    return assignType(0, bestNeed);
  }, "dfs");
  return dfs();
}
__name(solveResidualExactDfs, "solveResidualExactDfs");
function candidateSwitchSourceKinds(a, budget) {
  const list = [];
  if (a.sourceKind === "present:registry") {
    if (a.entry.resolvedUrl.status !== "present" || a.entry.resolvedUrl.value.scheme !== "https") {
      return list;
    }
    const isLd010 = a.entry.resolvedUrl.value.isStandardRegistryTarball && a.registryPkgCheck === "match" && budget.newHosts.has(a.entry.resolvedUrl.value.hostPort);
    const isLd019c = !a.entry.resolvedUrl.value.isStandardRegistryTarball && budget.surplusTarball > 0;
    if (isLd010 || isLd019c) list.push("present:registry");
  } else if (a.sourceKind === "present:tarball") {
    if (budget.surplusTarball > 0 && a.entry.resolvedUrl.status === "present" && a.entry.resolvedUrl.value.scheme === "https") {
      list.push("present:registry");
    }
  } else if (a.sourceKind === "present:git") {
    if (budget.surplusGit > 0) list.push("present:registry");
  } else if (a.sourceKind === "present:directory") {
    if (budget.surplusDirectory > 0 && a.entry.localPath.status === "present" && a.entry.localPath.value.kind === "within_repo") {
      list.push("present:registry", "present:tarball", "present:git");
    }
  } else if (a.sourceKind === "present:binary") {
    if (budget.surplusBinary > 0) {
      list.push(
        "present:registry",
        "present:tarball",
        "present:git",
        "present:directory",
        "unsupported",
        "absent"
      );
    }
  }
  return list;
}
__name(candidateSwitchSourceKinds, "candidateSwitchSourceKinds");
function runMinCostMaxFlow(adj, source, sink, requiredFlow, work) {
  const totalNodes = adj.length;
  const potentials = new Float64Array(totalNodes);
  const dist = new Float64Array(totalNodes);
  const parentNode = new Int32Array(totalNodes);
  const parentEdge = new Int32Array(totalNodes);
  let pushedFlow = 0;
  while (pushedFlow < requiredFlow) {
    dist.fill(Infinity);
    parentNode.fill(-1);
    parentEdge.fill(-1);
    dist[source] = 0;
    const heap = new MinHeap();
    heap.push(source, 0);
    while (heap.size > 0) {
      const cur = heap.pop();
      if (!chargeWork(work, 1)) return false;
      if (cur.dist !== dist[cur.node]) continue;
      const edges = adj[cur.node];
      for (let e = 0; e < edges.length; e += 1) {
        const edge = edges[e];
        if (edge.cap <= 0) continue;
        const nextDist = cur.dist + edge.cost + potentials[cur.node] - potentials[edge.to];
        if (nextDist < dist[edge.to]) {
          dist[edge.to] = nextDist;
          parentNode[edge.to] = cur.node;
          parentEdge[edge.to] = e;
          heap.push(edge.to, nextDist);
        }
      }
    }
    if (!Number.isFinite(dist[sink])) return false;
    for (let v = 0; v < totalNodes; v += 1) {
      if (Number.isFinite(dist[v])) potentials[v] = potentials[v] + dist[v];
    }
    let aug = requiredFlow - pushedFlow;
    for (let v = sink; v !== source; v = parentNode[v]) {
      const edge = adj[parentNode[v]][parentEdge[v]];
      if (edge.cap < aug) aug = edge.cap;
    }
    for (let v = sink; v !== source; v = parentNode[v]) {
      const u = parentNode[v];
      const eIdx = parentEdge[v];
      const edge = adj[u][eIdx];
      edge.cap -= aug;
      adj[v][edge.rev].cap += aug;
    }
    pushedFlow += aug;
  }
  return true;
}
__name(runMinCostMaxFlow, "runMinCostMaxFlow");
function solveNonUniformResidual(allRemPrep, remRes, addRes, budget) {
  const maxClones = Math.max(0, addRes.length - remRes.length);
  const remTypes = maxClones > 0 ? collapseRemTypesWithResidual(allRemPrep, remRes) : collapseByExactKey(remRes).map((t) => ({ entry: t.entry, baseCap: t.count }));
  const addTypes = collapseByExactKey(addRes);
  const remBySameVerStrong = /* @__PURE__ */ new Map();
  const remByNonSharedSrc = /* @__PURE__ */ new Map();
  const remBySwitch = /* @__PURE__ */ new Map();
  for (let i = 0; i < remTypes.length; i += 1) {
    const r = remTypes[i].entry;
    pushToBucket(
      remBySameVerStrong,
      encodeTupleParts([r.versionKey, r.sameSourceKey, r.pathQuery, r.strongSriKey]),
      i
    );
    if (!budget.sharedVersions.has(r.versionKey)) {
      pushToBucket(remByNonSharedSrc, r.sameSourceKey, i);
    }
    const verScope = budget.sharedVersions.has(r.versionKey) ? r.versionKey : "*";
    pushToBucket(
      remBySwitch,
      encodeTupleParts([verScope, r.sourceKind, r.switchInvariantKey]),
      i
    );
  }
  const addInEdges = Array.from({ length: addTypes.length }, () => []);
  const remOutEdges = Array.from({ length: remTypes.length }, () => []);
  const seenStamp = new Int32Array(remTypes.length);
  const work = { count: 0 };
  let maxBaseEdgeCost = 4;
  const considerBucket = /* @__PURE__ */ __name((bucket, aIdx, a, aZeroSurplusCmds, stamp) => {
    if (bucket === void 0) return true;
    for (let k = 0; k < bucket.length; k += 1) {
      const rIdx = bucket[k];
      if (seenStamp[rIdx] === stamp) continue;
      seenStamp[rIdx] = stamp;
      if (!chargeWork(work, 1)) return false;
      const meta = evaluateResidualEdge(remTypes[rIdx].entry, a, aZeroSurplusCmds, budget, work);
      if (work.count > MAX_MATCH_WORK) return false;
      if (meta !== null) {
        if (meta.scalarCost > maxBaseEdgeCost) maxBaseEdgeCost = meta.scalarCost;
        const edge = { rIdx, aIdx, meta };
        addInEdges[aIdx].push(edge);
        remOutEdges[rIdx].push(edge);
      }
    }
    return true;
  }, "considerBucket");
  for (let j = 0; j < addTypes.length; j += 1) {
    const a = addTypes[j].entry;
    const aZeroSurplusCmds = computeZeroSurplusCmds(a.binCmds, budget.surplusBinCmd);
    const stamp = j + 1;
    if (!considerBucket(
      remBySameVerStrong.get(
        encodeTupleParts([a.versionKey, a.sameSourceKey, a.pathQuery, a.strongSriKey])
      ),
      j,
      a,
      aZeroSurplusCmds,
      stamp
    )) {
      return false;
    }
    if (!budget.sharedVersions.has(a.versionKey)) {
      if (!considerBucket(remByNonSharedSrc.get(a.sameSourceKey), j, a, aZeroSurplusCmds, stamp)) {
        return false;
      }
    }
    const verScope = budget.sharedVersions.has(a.versionKey) ? a.versionKey : "*";
    const srcKinds = candidateSwitchSourceKinds(a, budget);
    for (let s = 0; s < srcKinds.length; s += 1) {
      if (!considerBucket(
        remBySwitch.get(encodeTupleParts([verScope, srcKinds[s], a.switchInvariantKey])),
        j,
        a,
        aZeroSurplusCmds,
        stamp
      )) {
        return false;
      }
    }
    if (addInEdges[j].length === 0) return false;
  }
  if (maxClones > 0) {
    const activeRem = [];
    for (let i = 0; i < remTypes.length; i += 1) {
      if (remOutEdges[i].length > 0) {
        activeRem.push(i);
      } else if (remTypes[i].baseCap > 0) {
        return false;
      }
    }
    const weights2 = createInitialWeights();
    for (let iter = 0; iter < MAX_REWEIGHT_ITERS; iter += 1) {
      const source = 0;
      const cloneHub = 1;
      const remOffset = 2;
      const addOffset = remOffset + activeRem.length;
      const sink = addOffset + addTypes.length;
      const adj = Array.from({ length: sink + 1 }, () => []);
      const remLocal = /* @__PURE__ */ new Map();
      addFlowEdge(adj, source, cloneHub, maxClones, 1, null);
      for (let i = 0; i < activeRem.length; i += 1) {
        const rIdx = activeRem[i];
        const rNode = remOffset + i;
        remLocal.set(rIdx, rNode);
        const baseCap = remTypes[rIdx].baseCap;
        if (baseCap > 0) {
          addFlowEdge(adj, source, rNode, baseCap, 0, null);
        }
        addFlowEdge(adj, cloneHub, rNode, maxClones, 0, null);
      }
      for (let j = 0; j < addTypes.length; j += 1) {
        const aNode = addOffset + j;
        const aCap = addTypes[j].count;
        addFlowEdge(adj, aNode, sink, aCap, 0, null);
        const edges = addInEdges[j];
        for (let e = 0; e < edges.length; e += 1) {
          const orig = edges[e];
          const rNode = remLocal.get(orig.rIdx);
          if (rNode === void 0) continue;
          if (!chargeWork(work, 1)) return false;
          const cap = Math.min(remTypes[orig.rIdx].baseCap + maxClones, aCap);
          const cost = computeWeightedEdgeCost(
            remTypes[orig.rIdx].entry,
            addTypes[orig.aIdx].entry,
            orig.meta,
            weights2,
            work
          );
          if (cost < 0) return false;
          addFlowEdge(adj, rNode, aNode, cap, cost, orig);
        }
      }
      if (!runMinCostMaxFlow(adj, source, sink, addRes.length, work)) return false;
      const assignedFlows = [];
      for (let i = 0; i < activeRem.length; i += 1) {
        const edges = adj[remOffset + i];
        for (let e = 0; e < edges.length; e += 1) {
          const edge = edges[e];
          if (edge.origEdge === null) continue;
          const usedFlow = adj[edge.to][edge.rev].cap;
          if (usedFlow > 0) {
            assignedFlows.push({
              r: remTypes[edge.origEdge.rIdx].entry,
              a: addTypes[edge.origEdge.aIdx].entry,
              meta: edge.origEdge.meta,
              flow: usedFlow
            });
          }
        }
      }
      const inspection = inspectAssignedBudget(assignedFlows, budget, work);
      if (inspection.workExceeded) return false;
      if (inspection.ok) return true;
      applyWeightPenalties(weights2, inspection, iter, maxBaseEdgeCost);
    }
    if (addTypes.length <= MAX_EXACT_DFS_TYPES) {
      const allAddIndices = [];
      for (let j = 0; j < addTypes.length; j += 1) allAddIndices.push(j);
      return solveResidualExactDfs(
        remTypes,
        addTypes,
        addInEdges,
        allAddIndices,
        remTypes.map((t) => t.baseCap),
        addTypes.map((t) => t.count),
        maxClones,
        budget,
        work
      );
    }
    return false;
  }
  const remCap = remTypes.map((t) => t.baseCap);
  const addCap = addTypes.map((t) => t.count);
  const inDeg = addInEdges.map((edges) => edges.length);
  const queue = [];
  for (let j = 0; j < addTypes.length; j += 1) {
    if (inDeg[j] === 1) queue.push(j);
  }
  const peeledFlows = [];
  let qHead = 0;
  while (qHead < queue.length) {
    if (!chargeWork(work, 1)) return false;
    const aIdx = queue[qHead];
    qHead += 1;
    const needed = addCap[aIdx];
    if (needed === 0) continue;
    let soleEdge = null;
    const edges = addInEdges[aIdx];
    for (let e = 0; e < edges.length; e += 1) {
      if (!chargeWork(work, 1)) return false;
      const candidate = edges[e];
      if (remCap[candidate.rIdx] > 0) {
        soleEdge = candidate;
        break;
      }
    }
    if (soleEdge === null || remCap[soleEdge.rIdx] < needed) return false;
    peeledFlows.push({
      r: remTypes[soleEdge.rIdx].entry,
      a: addTypes[aIdx].entry,
      meta: soleEdge.meta,
      flow: needed
    });
    remCap[soleEdge.rIdx] = remCap[soleEdge.rIdx] - needed;
    addCap[aIdx] = 0;
    if (remCap[soleEdge.rIdx] === 0) {
      const outEdges = remOutEdges[soleEdge.rIdx];
      for (let e = 0; e < outEdges.length; e += 1) {
        if (!chargeWork(work, 1)) return false;
        const nextA = outEdges[e].aIdx;
        if (addCap[nextA] === 0) continue;
        inDeg[nextA] = inDeg[nextA] - 1;
        if (inDeg[nextA] === 0) return false;
        if (inDeg[nextA] === 1) queue.push(nextA);
      }
    }
  }
  const remainingBudget = peeledFlows.length === 0 ? budget : subtractFlowsFromBudget(budget, peeledFlows, work);
  if (remainingBudget === null) return false;
  const components = [];
  const activeAddIndices = [];
  const remVisited = new Uint8Array(remTypes.length);
  const addVisited = new Uint8Array(addTypes.length);
  for (let startA = 0; startA < addTypes.length; startA += 1) {
    if (addCap[startA] === 0) continue;
    activeAddIndices.push(startA);
    if (addVisited[startA] === 1) continue;
    const compRem = [];
    const compAdd = [];
    const bfsQueue = [
      { side: "a", idx: startA }
    ];
    addVisited[startA] = 1;
    let bHead = 0;
    while (bHead < bfsQueue.length) {
      if (!chargeWork(work, 1)) return false;
      const cur = bfsQueue[bHead];
      bHead += 1;
      if (cur.side === "a") {
        compAdd.push(cur.idx);
        const edges = addInEdges[cur.idx];
        for (let e = 0; e < edges.length; e += 1) {
          if (!chargeWork(work, 1)) return false;
          const rIdx = edges[e].rIdx;
          if (remCap[rIdx] > 0 && remVisited[rIdx] === 0) {
            remVisited[rIdx] = 1;
            bfsQueue.push({ side: "r", idx: rIdx });
          }
        }
      } else {
        compRem.push(cur.idx);
        const edges = remOutEdges[cur.idx];
        for (let e = 0; e < edges.length; e += 1) {
          if (!chargeWork(work, 1)) return false;
          const aIdx = edges[e].aIdx;
          if (addCap[aIdx] > 0 && addVisited[aIdx] === 0) {
            addVisited[aIdx] = 1;
            bfsQueue.push({ side: "a", idx: aIdx });
          }
        }
      }
    }
    components.push({ compRem, compAdd });
  }
  if (components.length === 0) return true;
  const weights = createInitialWeights();
  for (let iter = 0; iter < MAX_REWEIGHT_ITERS; iter += 1) {
    const componentFlows = [];
    for (let c = 0; c < components.length; c += 1) {
      const { compRem, compAdd } = components[c];
      const remLocal = /* @__PURE__ */ new Map();
      const source = 0;
      const remOffset = 1;
      const addOffset = 1 + compRem.length;
      const sink = addOffset + compAdd.length;
      const adj = Array.from({ length: sink + 1 }, () => []);
      for (let i = 0; i < compRem.length; i += 1) {
        const rIdx = compRem[i];
        remLocal.set(rIdx, remOffset + i);
        addFlowEdge(adj, source, remOffset + i, remCap[rIdx], 0, null);
      }
      let requiredFlow = 0;
      for (let j = 0; j < compAdd.length; j += 1) {
        const aIdx = compAdd[j];
        const cap = addCap[aIdx];
        requiredFlow += cap;
        addFlowEdge(adj, addOffset + j, sink, cap, 0, null);
      }
      for (let j = 0; j < compAdd.length; j += 1) {
        const aIdx = compAdd[j];
        const aNode = addOffset + j;
        const edges = addInEdges[aIdx];
        for (let e = 0; e < edges.length; e += 1) {
          const orig = edges[e];
          const rNode = remLocal.get(orig.rIdx);
          if (rNode === void 0) continue;
          if (!chargeWork(work, 1)) return false;
          const cost = computeWeightedEdgeCost(
            remTypes[orig.rIdx].entry,
            addTypes[orig.aIdx].entry,
            orig.meta,
            weights,
            work
          );
          if (cost < 0) return false;
          addFlowEdge(
            adj,
            rNode,
            aNode,
            Math.min(remCap[orig.rIdx], addCap[aIdx]),
            cost,
            orig
          );
        }
      }
      if (!runMinCostMaxFlow(adj, source, sink, requiredFlow, work)) return false;
      for (let i = 0; i < compRem.length; i += 1) {
        const edges = adj[remOffset + i];
        for (let e = 0; e < edges.length; e += 1) {
          const edge = edges[e];
          if (edge.origEdge === null) continue;
          const usedFlow = adj[edge.to][edge.rev].cap;
          if (usedFlow > 0) {
            componentFlows.push({
              r: remTypes[edge.origEdge.rIdx].entry,
              a: addTypes[edge.origEdge.aIdx].entry,
              meta: edge.origEdge.meta,
              flow: usedFlow
            });
          }
        }
      }
    }
    const inspection = inspectAssignedBudget(componentFlows, remainingBudget, work);
    if (inspection.workExceeded) return false;
    if (inspection.ok) return true;
    applyWeightPenalties(weights, inspection, iter, maxBaseEdgeCost);
  }
  if (activeAddIndices.length <= MAX_EXACT_DFS_TYPES) {
    return solveResidualExactDfs(
      remTypes,
      addTypes,
      addInEdges,
      activeAddIndices,
      remCap,
      addCap,
      0,
      remainingBudget,
      work
    );
  }
  return false;
}
__name(solveNonUniformResidual, "solveNonUniformResidual");
function checkAmbiguousGroupConserved(remGroup, addGroup) {
  for (let i = 0; i < remGroup.length; i += 1) {
    if (hasUnknownInPackage(remGroup[i])) return false;
  }
  for (let i = 0; i < addGroup.length; i += 1) {
    if (hasUnknownInPackage(addGroup[i])) return false;
  }
  const remPrep = [];
  const addPrep = [];
  const remVersions = /* @__PURE__ */ new Set();
  const addVersions = /* @__PURE__ */ new Set();
  const remHosts = /* @__PURE__ */ new Set();
  let remInstall = 0;
  let addInstall = 0;
  let remPrepare = 0;
  let addPrepare = 0;
  let remTarball = 0;
  let addTarball = 0;
  let remGit = 0;
  let addGit = 0;
  let remDirectory = 0;
  let addDirectory = 0;
  let remBinary = 0;
  let addBinary = 0;
  let remBin = 0;
  let addBin = 0;
  let uniformBaseKey = null;
  let isUniformBase = remGroup.length > 0;
  for (let i = 0; i < remGroup.length; i += 1) {
    const p = prepareEntry(remGroup[i]);
    remPrep.push(p);
    remVersions.add(p.versionKey);
    if (p.entry.resolvedUrl.status === "present") {
      remHosts.add(p.entry.resolvedUrl.value.hostPort);
    }
    if (p.hasInstallScript === "true") remInstall += 1;
    if (p.prepare === "true") remPrepare += 1;
    if (isNonRegistryTarball(p.entry)) remTarball += 1;
    if (p.sourceKind === "present:git") remGit += 1;
    if (p.sourceKind === "present:directory") remDirectory += 1;
    if (p.sourceKind === "present:binary") remBinary += 1;
    if (hasEffectiveBin(p.entry, p.binCmds)) remBin += 1;
    if (uniformBaseKey === null) uniformBaseKey = p.exactFullKey;
    else if (p.exactFullKey !== uniformBaseKey) isUniformBase = false;
  }
  const newHosts = /* @__PURE__ */ new Set();
  for (let i = 0; i < addGroup.length; i += 1) {
    const p = prepareEntry(addGroup[i]);
    addPrep.push(p);
    addVersions.add(p.versionKey);
    if (p.entry.resolvedUrl.status === "present" && !remHosts.has(p.entry.resolvedUrl.value.hostPort)) {
      newHosts.add(p.entry.resolvedUrl.value.hostPort);
    }
    if (p.hasInstallScript === "true") addInstall += 1;
    if (p.prepare === "true") addPrepare += 1;
    if (isNonRegistryTarball(p.entry)) addTarball += 1;
    if (p.sourceKind === "present:git") addGit += 1;
    if (p.sourceKind === "present:directory") addDirectory += 1;
    if (p.sourceKind === "present:binary") addBinary += 1;
    if (hasEffectiveBin(p.entry, p.binCmds)) addBin += 1;
  }
  const sharedVersions = /* @__PURE__ */ new Set();
  for (const v of addVersions) {
    if (remVersions.has(v)) sharedVersions.add(v);
  }
  const remCmdCounts = countBinCommands(remPrep);
  const addCmdCounts = countBinCommands(addPrep);
  const surplusBinCmd = /* @__PURE__ */ new Map();
  for (const [cmd, addCount] of addCmdCounts) {
    surplusBinCmd.set(cmd, Math.max(0, addCount - (remCmdCounts.get(cmd) ?? 0)));
  }
  const remUsed = new Array(remPrep.length).fill(false);
  const addUsed = new Array(addPrep.length).fill(false);
  const remByExact = /* @__PURE__ */ new Map();
  for (let i = 0; i < remPrep.length; i += 1) {
    pushToBucket(remByExact, remPrep[i].exactFullKey, i);
  }
  for (let j = 0; j < addPrep.length; j += 1) {
    const matchIdx = takeFirstAvailableIndex(remByExact.get(addPrep[j].exactFullKey), remUsed);
    if (matchIdx !== -1) {
      remUsed[matchIdx] = true;
      addUsed[j] = true;
    }
  }
  const remByNonSharedTuple = /* @__PURE__ */ new Map();
  for (let i = 0; i < remPrep.length; i += 1) {
    if (remUsed[i] === true) continue;
    const r = remPrep[i];
    if (sharedVersions.has(r.versionKey)) continue;
    pushToBucket(remByNonSharedTuple, r.baseSecurityTuple, i);
  }
  for (let j = 0; j < addPrep.length; j += 1) {
    if (addUsed[j] === true) continue;
    const a = addPrep[j];
    if (sharedVersions.has(a.versionKey)) continue;
    const matchIdx = takeFirstAvailableIndex(
      remByNonSharedTuple.get(a.baseSecurityTuple),
      remUsed
    );
    if (matchIdx !== -1) {
      remUsed[matchIdx] = true;
      addUsed[j] = true;
    }
  }
  const remRes = [];
  for (let i = 0; i < remPrep.length; i += 1) {
    if (remUsed[i] !== true) remRes.push(remPrep[i]);
  }
  const addRes = [];
  for (let j = 0; j < addPrep.length; j += 1) {
    if (addUsed[j] !== true) addRes.push(addPrep[j]);
  }
  if (addRes.length === 0) return true;
  const budget = {
    surplusInstall: Math.max(0, addInstall - remInstall),
    surplusPrepare: Math.max(0, addPrepare - remPrepare),
    surplusTarball: Math.max(0, addTarball - remTarball),
    surplusGit: Math.max(0, addGit - remGit),
    surplusDirectory: Math.max(0, addDirectory - remDirectory),
    surplusBinary: Math.max(0, addBinary - remBinary),
    surplusBin: Math.max(0, addBin - remBin),
    surplusBinCmd,
    newHosts,
    sharedVersions
  };
  if (isUniformBase && uniformBaseKey !== null && remPrep.length > 0) {
    const baseRef = remPrep[0];
    const work = { count: 0 };
    for (let j = 0; j < addRes.length; j += 1) {
      const a = addRes[j];
      if (a.exactFullKey === uniformBaseKey) continue;
      const aZeroSurplusCmds = computeZeroSurplusCmds(a.binCmds, budget.surplusBinCmd);
      const meta = evaluateResidualEdge(baseRef, a, aZeroSurplusCmds, budget, work);
      if (meta === null || work.count > MAX_MATCH_WORK) return false;
      consumeEdgeBudget(budget, baseRef, a, meta);
    }
    return true;
  }
  return solveNonUniformResidual(remPrep, remRes, addRes, budget);
}
__name(checkAmbiguousGroupConserved, "checkAmbiguousGroupConserved");
function groupByKey(items, keyFn) {
  const map = /* @__PURE__ */ new Map();
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const key = keyFn(item);
    const list = map.get(key);
    if (list === void 0) {
      map.set(key, [item]);
    } else {
      list.push(item);
    }
  }
  return map;
}
__name(groupByKey, "groupByKey");
function byLocator(a, b) {
  return compareCodePoint(a.locator, b.locator);
}
__name(byLocator, "byLocator");
function isPresentTrue(ev) {
  return ev.status === "present" && ev.value === true;
}
__name(isPresentTrue, "isPresentTrue");
function isAbsentOrPresentFalse(ev) {
  return ev.status === "absent" || ev.status === "present" && ev.value === false;
}
__name(isAbsentOrPresentFalse, "isAbsentOrPresentFalse");
function findVersionSeparator(spec) {
  if (spec.startsWith("@")) {
    const slashIdx = spec.indexOf("/");
    if (slashIdx <= 1) return -1;
    const atIdx2 = spec.indexOf("@", slashIdx + 1);
    return atIdx2 > slashIdx + 1 ? atIdx2 : -1;
  }
  const atIdx = spec.indexOf("@");
  return atIdx > 0 ? atIdx : -1;
}
__name(findVersionSeparator, "findVersionSeparator");
function extractPeerSpecIdentity(headSpec) {
  let prefix = "";
  let rest = headSpec;
  while (true) {
    const atIdx = findVersionSeparator(rest);
    if (atIdx <= 0) return prefix + rest;
    if (rest.startsWith("@npm:", atIdx)) {
      prefix += rest.slice(0, atIdx + 5);
      rest = rest.slice(atIdx + 5);
      continue;
    }
    return prefix + rest.slice(0, atIdx);
  }
}
__name(extractPeerSpecIdentity, "extractPeerSpecIdentity");
function extractPeerContextSignature(entry) {
  const suffix = entry.snapshotKey.startsWith(entry.basePackageKey) ? entry.snapshotKey.slice(entry.basePackageKey.length) : "";
  const stack = [{ name: null, children: [], isPatchHash: false }];
  let i = 0;
  while (i < suffix.length) {
    const ch = suffix[i];
    if (ch === "(") {
      let j = i + 1;
      while (j < suffix.length && suffix[j] !== "(" && suffix[j] !== ")") {
        j += 1;
      }
      const headSpec = suffix.slice(i + 1, j);
      const isPatchHash = headSpec.startsWith("patch_hash=");
      stack.push({
        name: isPatchHash ? null : extractPeerSpecIdentity(headSpec),
        children: [],
        isPatchHash
      });
      i = j;
      continue;
    }
    if (ch === ")") {
      if (stack.length <= 1) break;
      const frame = stack.pop();
      const parent = stack[stack.length - 1];
      if (!frame.isPatchHash && frame.name !== null && frame.name.length > 0 && !parent.isPatchHash) {
        if (frame.children.length > 1) frame.children.sort(compareCodePoint);
        parent.children.push(encodeTupleParts([frame.name, ...frame.children]));
      }
      i += 1;
      continue;
    }
    i += 1;
  }
  const root = stack[0];
  root.children.sort(compareCodePoint);
  return encodeTupleParts([encodeEffectiveBool(entry.optional), ...root.children]);
}
__name(extractPeerContextSignature, "extractPeerContextSignature");
function aggregatePnpmPatchedAdded(delta) {
  if (delta.format !== "pnpm-v9") return [];
  const buckets = /* @__PURE__ */ new Map();
  const getSubBucket = /* @__PURE__ */ __name((basePackageKey, peerSig) => {
    let baseBucket = buckets.get(basePackageKey);
    if (baseBucket === void 0) {
      baseBucket = /* @__PURE__ */ new Map();
      buckets.set(basePackageKey, baseBucket);
    }
    let sub = baseBucket.get(peerSig);
    if (sub === void 0) {
      sub = {
        addedNewKeys: [],
        removedPatchedCount: 0,
        flippedToPatchedKeys: []
      };
      baseBucket.set(peerSig, sub);
    }
    return sub;
  }, "getSubBucket");
  for (let i = 0; i < delta.snapshotAdded.length; i += 1) {
    const entry = delta.snapshotAdded[i];
    if (entry.patched.status === "unknown") continue;
    if (isPresentTrue(entry.patched)) {
      getSubBucket(entry.basePackageKey, extractPeerContextSignature(entry)).addedNewKeys.push(
        entry.snapshotKey
      );
    }
  }
  for (let i = 0; i < delta.snapshotRemoved.length; i += 1) {
    const entry = delta.snapshotRemoved[i];
    if (entry.patched.status === "unknown") continue;
    if (isPresentTrue(entry.patched)) {
      getSubBucket(entry.basePackageKey, extractPeerContextSignature(entry)).removedPatchedCount += 1;
    }
  }
  for (let i = 0; i < delta.snapshotChangedPairs.length; i += 1) {
    const pair = delta.snapshotChangedPairs[i];
    if (pair.base.patched.status === "unknown" || pair.head.patched.status === "unknown") continue;
    if (isPresentTrue(pair.head.patched) && isAbsentOrPresentFalse(pair.base.patched)) {
      getSubBucket(
        pair.head.basePackageKey,
        extractPeerContextSignature(pair.head)
      ).flippedToPatchedKeys.push(pair.head.snapshotKey);
    }
  }
  const out = [];
  for (const basePackageKey of [...buckets.keys()].sort(compareCodePoint)) {
    const baseBucket = buckets.get(basePackageKey);
    let addedContextCount = 0;
    const deltaHeadPatchedKeys = /* @__PURE__ */ new Set();
    for (const sub of baseBucket.values()) {
      const netNew = Math.max(0, sub.addedNewKeys.length - sub.removedPatchedCount);
      const subAdded = netNew + sub.flippedToPatchedKeys.length;
      if (subAdded > 0) {
        addedContextCount += subAdded;
        for (let i = 0; i < sub.flippedToPatchedKeys.length; i += 1) {
          deltaHeadPatchedKeys.add(sub.flippedToPatchedKeys[i]);
        }
        if (netNew > 0) {
          for (let i = 0; i < sub.addedNewKeys.length; i += 1) {
            deltaHeadPatchedKeys.add(sub.addedNewKeys[i]);
          }
        }
      }
    }
    if (addedContextCount > 0) {
      const snapshotKeys = [...deltaHeadPatchedKeys].sort(compareCodePoint);
      out.push({
        basePackageKey,
        addedContextCount,
        totalHeadContextCount: snapshotKeys.length,
        snapshotKeys
      });
    }
  }
  return out;
}
__name(aggregatePnpmPatchedAdded, "aggregatePnpmPatchedAdded");
function diffLockDelta(delta) {
  const diagnostics = [];
  const existingIndex = new DiagnosticIndex();
  const emittedExact = /* @__PURE__ */ new Set();
  for (let i = 0; i < delta.diagnostics.length; i += 1) {
    const d = delta.diagnostics[i];
    diagnostics.push(d);
    existingIndex.add(d);
  }
  const propagatePkg = /* @__PURE__ */ __name((entry) => {
    const codes = collectUnknownCodesInPackage(entry);
    for (let i = 0; i < codes.length; i += 1) {
      emitUnknownPackageIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        delta.file,
        entry.locator,
        codes[i]
      );
    }
  }, "propagatePkg");
  for (let i = 0; i < delta.changedPairs.length; i += 1) {
    const pair = delta.changedPairs[i];
    propagatePkg(pair.base);
    propagatePkg(pair.head);
  }
  for (let i = 0; i < delta.added.length; i += 1) {
    propagatePkg(delta.added[i]);
  }
  for (let i = 0; i < delta.removed.length; i += 1) {
    propagatePkg(delta.removed[i]);
  }
  const propagateSnap = /* @__PURE__ */ __name((entry) => {
    const codes = collectUnknownCodesInSnapshot(entry);
    for (let i = 0; i < codes.length; i += 1) {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        delta.file,
        entry.snapshotKey,
        codes[i]
      );
    }
  }, "propagateSnap");
  for (let i = 0; i < delta.snapshotChangedPairs.length; i += 1) {
    const pair = delta.snapshotChangedPairs[i];
    propagateSnap(pair.base);
    propagateSnap(pair.head);
  }
  for (let i = 0; i < delta.snapshotAdded.length; i += 1) {
    propagateSnap(delta.snapshotAdded[i]);
  }
  for (let i = 0; i < delta.snapshotRemoved.length; i += 1) {
    propagateSnap(delta.snapshotRemoved[i]);
  }
  if (delta.overridesBase.status === "unknown") {
    emitUnknownLockOverridesIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      delta.file,
      delta.overridesBase.code
    );
  }
  if (delta.overridesHead.status === "unknown") {
    emitUnknownLockOverridesIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      delta.file,
      delta.overridesHead.code
    );
  }
  propagateLockPatchedDepsUnknown(
    diagnostics,
    existingIndex,
    emittedExact,
    delta.file,
    delta.patchedDependenciesBase
  );
  propagateLockPatchedDepsUnknown(
    diagnostics,
    existingIndex,
    emittedExact,
    delta.file,
    delta.patchedDependenciesHead
  );
  const modified = [];
  for (let i = 0; i < delta.changedPairs.length; i += 1) {
    const pair = delta.changedPairs[i];
    modified.push({
      matchLayer: "exact",
      base: pair.base,
      head: pair.head
    });
  }
  const finalRemoved = [];
  const finalAdded = [];
  const remEligible = [];
  const addEligible = [];
  const sortedRemoved = delta.removed.slice().sort(byLocator);
  for (let i = 0; i < sortedRemoved.length; i += 1) {
    const entry = sortedRemoved[i];
    if (entry.effectiveName.status === "present") remEligible.push(entry);
    else finalRemoved.push(entry);
  }
  const sortedAdded = delta.added.slice().sort(byLocator);
  for (let i = 0; i < sortedAdded.length; i += 1) {
    const entry = sortedAdded[i];
    if (entry.effectiveName.status === "present") addEligible.push(entry);
    else finalAdded.push(entry);
  }
  let remPool = remEligible;
  let addPool = addEligible;
  if (delta.format === "npm-v3") {
    const matchedRem = /* @__PURE__ */ new Set();
    const matchedAdd = /* @__PURE__ */ new Set();
    const remWithVer = remPool.filter((e) => e.version.status === "present");
    const addWithVer = addPool.filter((e) => e.version.status === "present");
    const nameVerKey = /* @__PURE__ */ __name((entry) => encodeTupleParts([
      entry.effectiveName.status === "present" ? entry.effectiveName.value : "",
      entry.version.status === "present" ? entry.version.value : ""
    ]), "nameVerKey");
    const remGroups = groupByKey(remWithVer, nameVerKey);
    const addGroups = groupByKey(addWithVer, nameVerKey);
    const keySet = /* @__PURE__ */ new Set();
    for (const k of remGroups.keys()) keySet.add(k);
    for (const k of addGroups.keys()) keySet.add(k);
    const allKeys = [...keySet].sort(compareCodePoint);
    for (let i = 0; i < allKeys.length; i += 1) {
      const key = allKeys[i];
      const remGroup = remGroups.get(key);
      const addGroup = addGroups.get(key);
      if (remGroup !== void 0 && addGroup !== void 0 && remGroup.length === 1 && addGroup.length === 1) {
        const base = remGroup[0];
        const head = addGroup[0];
        modified.push({ matchLayer: "name_version", base, head });
        matchedRem.add(base);
        matchedAdd.add(head);
      }
    }
    if (matchedRem.size > 0) {
      remPool = remPool.filter((e) => !matchedRem.has(e));
      addPool = addPool.filter((e) => !matchedAdd.has(e));
    }
  }
  const remByName = groupByKey(
    remPool,
    (e) => e.effectiveName.status === "present" ? e.effectiveName.value : ""
  );
  const addByName = groupByKey(
    addPool,
    (e) => e.effectiveName.status === "present" ? e.effectiveName.value : ""
  );
  const nameSet = /* @__PURE__ */ new Set();
  for (const k of remByName.keys()) nameSet.add(k);
  for (const k of addByName.keys()) nameSet.add(k);
  const allNames = [...nameSet].sort(compareCodePoint);
  const ambiguousGroups = [];
  for (let i = 0; i < allNames.length; i += 1) {
    const effectiveName = allNames[i];
    const remGroup = (remByName.get(effectiveName) ?? []).sort(byLocator);
    const addGroup = (addByName.get(effectiveName) ?? []).sort(byLocator);
    if (addGroup.length === 0) {
      appendAll(finalRemoved, remGroup);
    } else if (remGroup.length === 0) {
      appendAll(finalAdded, addGroup);
    } else if (remGroup.length === 1 && addGroup.length === 1) {
      modified.push({
        matchLayer: "name_unique",
        base: remGroup[0],
        head: addGroup[0]
      });
    } else {
      const tupleConserved = checkAmbiguousGroupConserved(remGroup, addGroup);
      if (!tupleConserved) {
        diagnostics.push({
          level: "error",
          code: "DIFF_AMBIGUOUS_SECURITY_SWAP",
          file: delta.file,
          entryKey: effectiveName,
          message: AMBIGUOUS_SWAP_MESSAGE
        });
      }
      ambiguousGroups.push({
        effectiveName,
        removed: remGroup,
        added: addGroup,
        tupleConserved
      });
    }
  }
  const pnpmPatchedAdded = aggregatePnpmPatchedAdded(delta);
  modified.sort(
    (a, b) => compareCodePoint(a.head.locator, b.head.locator) || compareCodePoint(a.base.locator, b.base.locator) || compareCodePoint(a.matchLayer, b.matchLayer)
  );
  finalAdded.sort(byLocator);
  finalRemoved.sort(byLocator);
  ambiguousGroups.sort((a, b) => compareCodePoint(a.effectiveName, b.effectiveName));
  diagnostics.sort(compareDiagnostics3);
  return {
    file: delta.file,
    format: delta.format,
    changeKind: delta.changeKind,
    modified,
    added: finalAdded,
    removed: finalRemoved,
    ambiguousGroups,
    pnpmPatchedAdded,
    overridesBase: delta.overridesBase,
    overridesHead: delta.overridesHead,
    patchedDependenciesBase: delta.patchedDependenciesBase,
    patchedDependenciesHead: delta.patchedDependenciesHead,
    diagnostics
  };
}
__name(diffLockDelta, "diffLockDelta");
function buildChangeSet(input) {
  const locks = input.lockDeltas.map(diffLockDelta).sort((a, b) => compareCodePoint(a.file, b.file) || compareCodePoint(a.format, b.format));
  const policies = input.policyDeltas.slice().sort((a, b) => compareCodePoint(a.file, b.file) || compareCodePoint(a.format, b.format));
  const files = input.files.slice().sort(
    (a, b) => compareCodePoint(a.path, b.path) || compareCodePoint(a.role, b.role) || compareCodePoint(a.changeKind, b.changeKind)
  );
  const diagnostics = [];
  if (input.diagnostics !== void 0) {
    appendAll(diagnostics, input.diagnostics);
  }
  for (let i = 0; i < locks.length; i += 1) {
    appendAll(diagnostics, locks[i].diagnostics);
  }
  for (let i = 0; i < policies.length; i += 1) {
    const policy = policies[i];
    const existingIndex = new DiagnosticIndex();
    const emittedExact = /* @__PURE__ */ new Set();
    for (let j = 0; j < policy.diagnostics.length; j += 1) {
      const d = policy.diagnostics[j];
      diagnostics.push(d);
      existingIndex.add(d);
    }
    propagatePolicySideUnknown(diagnostics, existingIndex, emittedExact, policy, "base");
    propagatePolicySideUnknown(diagnostics, existingIndex, emittedExact, policy, "head");
  }
  diagnostics.sort(compareDiagnostics3);
  return {
    locks,
    policies,
    files,
    diagnostics
  };
}
__name(buildChangeSet, "buildChangeSet");

// src/rules/sanitize.ts
var MAX_SANITIZE_NESTING = 16;
var MAX_SCHEME_LEN = 32;
var UNICODE_WS_OR_CTRL_RE = /[\s\p{Cc}\p{Cf}\p{Z}]+/gu;
var WHITESPACE_RE = /\s/;
var SAFE_GIT_FRAGMENT_RE = /^[0-9A-Za-z._/-]+$/;
var URL_SCHEMES = /* @__PURE__ */ new Set([
  "http",
  "https",
  "git",
  "git+https",
  "git+http",
  "git+ssh",
  "ssh"
]);
var GIT_SHORTHAND_SCHEMES = /* @__PURE__ */ new Set([
  "github",
  "gitlab",
  "bitbucket"
]);
var KNOWN_NON_URL_SCHEMES = /* @__PURE__ */ new Set([
  "file",
  "link",
  "portal",
  "workspace",
  "patch",
  "github",
  "gitlab",
  "bitbucket",
  "npm",
  "jsr",
  "catalog"
]);
function isAsciiLetter(code) {
  return code >= 65 && code <= 90 || code >= 97 && code <= 122;
}
__name(isAsciiLetter, "isAsciiLetter");
function isSchemeChar(code) {
  return isAsciiLetter(code) || code >= 48 && code <= 57 || code === 43 || // +
  code === 46 || // .
  code === 45;
}
__name(isSchemeChar, "isSchemeChar");
function isAsciiWhitespace2(code) {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 11 || code === 12;
}
__name(isAsciiWhitespace2, "isAsciiWhitespace");
function isWhitespaceChar(s, index) {
  const code = s.charCodeAt(index);
  return isAsciiWhitespace2(code) || code > 127 && WHITESPACE_RE.test(s[index]);
}
__name(isWhitespaceChar, "isWhitespaceChar");
function containsSchemeSyntax(raw) {
  let runStart = -1;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (runStart === -1) {
      if (isAsciiLetter(code)) {
        runStart = i;
      }
    } else if (code === 58) {
      if (i - runStart >= 2) return true;
      runStart = -1;
    } else if (!isSchemeChar(code)) {
      runStart = -1;
    }
  }
  return false;
}
__name(containsSchemeSyntax, "containsSchemeSyntax");
function isDelimiterBoundary(seg, index, startPos) {
  if (index === startPos) return true;
  const prev = seg.charCodeAt(index - 1);
  return prev === 64 || // @
  prev === 40 || // (
  prev === 44 || // ,
  prev === 61 || // =
  isWhitespaceChar(seg, index - 1);
}
__name(isDelimiterBoundary, "isDelimiterBoundary");
function isNpmPrefixAt(seg, index, end) {
  if (index + 4 > end) return false;
  const c0 = seg.charCodeAt(index) | 32;
  const c1 = seg.charCodeAt(index + 1) | 32;
  const c2 = seg.charCodeAt(index + 2) | 32;
  return c0 === 110 && c1 === 112 && c2 === 109 && seg.charCodeAt(index + 3) === 58;
}
__name(isNpmPrefixAt, "isNpmPrefixAt");
function hasProtoSepAt(seg, colonIdx, end) {
  return colonIdx + 2 < end && seg.charCodeAt(colonIdx + 1) === 47 && seg.charCodeAt(colonIdx + 2) === 47;
}
__name(hasProtoSepAt, "hasProtoSepAt");
function matchStandaloneSchemeEnd(seg, start, end) {
  if (start >= end || !isAsciiLetter(seg.charCodeAt(start))) return -1;
  let j = start + 1;
  while (j < end && isSchemeChar(seg.charCodeAt(j))) {
    j += 1;
  }
  if (j - start < 2 || j >= end || seg.charCodeAt(j) !== 58) {
    return -1;
  }
  const schemeLen = j - start;
  if (schemeLen <= MAX_SCHEME_LEN) return j;
  if (hasProtoSepAt(seg, j, end)) return j;
  return -1;
}
__name(matchStandaloneSchemeEnd, "matchStandaloneSchemeEnd");
function probeBoundedSchemeEnd(seg, start, end) {
  if (start >= end || !isAsciiLetter(seg.charCodeAt(start))) return -1;
  const limit = Math.min(end, start + MAX_SCHEME_LEN + 1);
  let j = start + 1;
  while (j < limit && isSchemeChar(seg.charCodeAt(j))) {
    j += 1;
  }
  if (j - start < 2 || j - start > MAX_SCHEME_LEN || j >= end || seg.charCodeAt(j) !== 58) {
    return -1;
  }
  return j;
}
__name(probeBoundedSchemeEnd, "probeBoundedSchemeEnd");
function findPackageAtIndex(seg, start, end) {
  if (start >= end) return -1;
  const scoped = seg.charCodeAt(start) === 64;
  let slashIdx = -1;
  for (let i = start; i < end; i += 1) {
    const code = seg.charCodeAt(i);
    if (code === 63 || code === 35 || code === 40 || code === 41 || isAsciiWhitespace2(code) || code >= 128 && WHITESPACE_RE.test(seg[i]) || code === 58 && hasProtoSepAt(seg, i, end)) {
      return -1;
    }
    if (scoped) {
      if (i === start) continue;
      if (slashIdx === -1) {
        if (code === 64) return -1;
        if (code === 47) {
          if (i <= start + 1) return -1;
          slashIdx = i;
        }
      } else if (code === 64) {
        return i > slashIdx + 1 ? i : -1;
      }
    } else if (code === 64) {
      return i > start ? i : -1;
    }
  }
  return -1;
}
__name(findPackageAtIndex, "findPackageAtIndex");
function isAsciiDigit2(code) {
  return code >= 48 && code <= 57;
}
__name(isAsciiDigit2, "isAsciiDigit");
function analyzeParenStructure(seg, start, end) {
  let depth = 0;
  let lastBadCloseIdx = -1;
  for (let i = start; i < end; i += 1) {
    const ch = seg.charCodeAt(i);
    if (ch === 40) {
      depth += 1;
    } else if (ch === 41) {
      depth -= 1;
      if (depth < 0) return { balanced: false, lastBadCloseIdx: end };
      if (i + 1 < end) {
        const next = seg.charCodeAt(i + 1);
        if (next !== 40 && next !== 41) {
          lastBadCloseIdx = i;
        }
      }
    }
  }
  return { balanced: depth === 0, lastBadCloseIdx };
}
__name(analyzeParenStructure, "analyzeParenStructure");
function findBalancedClosingParen(seg, start, end, enclosingDepth) {
  if (enclosingDepth <= 0) return end;
  let innerDepth = 0;
  for (let i = start; i < end; i += 1) {
    const ch = seg.charCodeAt(i);
    if (ch === 40) {
      innerDepth += 1;
    } else if (ch === 41) {
      if (innerDepth === 0) return i;
      innerDepth -= 1;
    }
  }
  return end;
}
__name(findBalancedClosingParen, "findBalancedClosingParen");
function findSafeNestedBound(seg, start, end, enclosingDepth, parensBalanced, lastBadCloseIdx) {
  if (enclosingDepth <= 0 || !parensBalanced) return end;
  const bound = findBalancedClosingParen(seg, start, end, enclosingDepth);
  if (bound === end || bound <= lastBadCloseIdx) return end;
  return bound;
}
__name(findSafeNestedBound, "findSafeNestedBound");
function isSemverComparatorToken(raw, start, len) {
  let pos = start;
  if (pos >= len) return false;
  const c0 = raw.charCodeAt(pos);
  if (c0 === 118 || c0 === 86) {
    pos += 1;
    if (pos >= len) return false;
  }
  if (!isAsciiDigit2(raw.charCodeAt(pos))) return false;
  for (let i = pos; i < len; i += 1) {
    const ch = raw.charCodeAt(i);
    if (ch === 41 || ch === 62 || isAsciiWhitespace2(ch) || ch > 127 && WHITESPACE_RE.test(raw[i])) {
      break;
    }
    if (ch === 64 || ch === 63 || ch === 35 || ch === 58 && hasProtoSepAt(raw, i, len)) {
      return false;
    }
  }
  return true;
}
__name(isSemverComparatorToken, "isSemverComparatorToken");
function splitOverrideChainSegments(raw) {
  const len = raw.length;
  let lead = 0;
  while (lead < len && isWhitespaceChar(raw, lead)) {
    lead += 1;
  }
  if (lead >= len || isNpmPrefixAt(raw, lead, len) || matchStandaloneSchemeEnd(raw, lead, len) !== -1 || !analyzeParenStructure(raw, lead, len).balanced) {
    return null;
  }
  let parenDepth = 0;
  const splitIndices = [];
  for (let i = lead; i < len; i += 1) {
    const ch = raw.charCodeAt(i);
    if (ch === 63 || ch === 35 || ch === 58 && hasProtoSepAt(raw, i, len)) {
      break;
    }
    if (isAsciiLetter(ch) && isDelimiterBoundary(raw, i, lead)) {
      const sc = probeBoundedSchemeEnd(raw, i, len);
      if (sc !== -1 && raw.slice(i, sc).toLowerCase() !== "npm") {
        break;
      }
    }
    if (ch === 40) {
      parenDepth += 1;
      continue;
    }
    if (ch === 41) {
      if (parenDepth > 0) parenDepth -= 1;
      continue;
    }
    if (ch !== 62 || parenDepth !== 0 || i === 0 || i + 1 >= len) {
      continue;
    }
    const next = raw.charCodeAt(i + 1);
    const prev = raw.charCodeAt(i - 1);
    if (next === 61 || next === 62 || prev === 64 || prev === 61 || prev === 60 || prev === 62) {
      continue;
    }
    let pIdx = i - 1;
    while (pIdx >= 0 && isWhitespaceChar(raw, pIdx)) {
      pIdx -= 1;
    }
    if (pIdx < 0) continue;
    const prevNonWs = raw.charCodeAt(pIdx);
    if (prevNonWs === 64 || prevNonWs === 124 || prevNonWs === 38) {
      continue;
    }
    let nIdx = i + 1;
    while (nIdx < len && isWhitespaceChar(raw, nIdx)) {
      nIdx += 1;
    }
    if (nIdx >= len || raw.charCodeAt(nIdx) === 61 || isSemverComparatorToken(raw, nIdx, len)) {
      continue;
    }
    splitIndices.push(i);
  }
  if (splitIndices.length === 0) return null;
  const segments = [];
  let start = 0;
  for (let i = 0; i < splitIndices.length; i += 1) {
    const idx = splitIndices[i];
    segments.push(raw.slice(start, idx));
    start = idx + 1;
  }
  segments.push(raw.slice(start));
  return segments;
}
__name(splitOverrideChainSegments, "splitOverrideChainSegments");
function stripTrailingSchemeChars(chunks) {
  while (chunks.length > 0) {
    const last = chunks[chunks.length - 1];
    let k = last.length;
    while (k > 0 && isSchemeChar(last.charCodeAt(k - 1))) {
      k -= 1;
    }
    if (k === 0) {
      chunks.pop();
      continue;
    }
    if (k < last.length) {
      chunks[chunks.length - 1] = last.slice(0, k);
    }
    break;
  }
}
__name(stripTrailingSchemeChars, "stripTrailingSchemeChars");
function hasOpaqueQueryInRawUrl(rawUrl) {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1) return false;
  const hashIdx = rawUrl.indexOf("#", qIdx + 1);
  const query = hashIdx === -1 ? rawUrl.slice(qIdx + 1) : rawUrl.slice(qIdx + 1, hashIdx);
  if (query.length === 0) return false;
  const parts = query.split("&");
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (part.length === 0) continue;
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) return true;
    let decoded;
    try {
      decoded = decodeURIComponent(part.slice(eqIdx + 1));
    } catch {
      return true;
    }
    const stripped = decoded.replaceAll("=", "").replace(UNICODE_WS_OR_CTRL_RE, "");
    if (stripped.length === 0) return true;
  }
  return false;
}
__name(hasOpaqueQueryInRawUrl, "hasOpaqueQueryInRawUrl");
function safePublicUrl(url) {
  if (hasOpaqueQueryInRawUrl(url.pathQuery)) {
    const qIdx = url.publicUrl.indexOf("?");
    if (qIdx !== -1) {
      return `${url.publicUrl.slice(0, qIdx)}?<redacted>`;
    }
  }
  return url.publicUrl;
}
__name(safePublicUrl, "safePublicUrl");
function sanitizeCanonicalUrlString(rawUrl) {
  const res = canonicalizeUrl(rawUrl);
  if (!res.ok) return "<invalid-url>";
  if (hasOpaqueQueryInRawUrl(rawUrl)) {
    const qIdx = res.value.publicUrl.indexOf("?");
    if (qIdx !== -1) {
      return `${res.value.publicUrl.slice(0, qIdx)}?<redacted>`;
    }
  }
  return res.value.publicUrl;
}
__name(sanitizeCanonicalUrlString, "sanitizeCanonicalUrlString");
function isBaseSegmentDelimiter(s, index) {
  const code = s.charCodeAt(index);
  return code === 47 || // /
  code === 92 || // \
  code === 44 || // ,
  code === 61 || // =
  code === 59 || // ;
  code === 62 || // >
  isWhitespaceChar(s, index);
}
__name(isBaseSegmentDelimiter, "isBaseSegmentDelimiter");
function computeHasAtAfterMatchingClose(base) {
  const len = base.length;
  const result = new Uint8Array(len);
  const hasAtAtDepth = [false];
  for (let i = len - 1; i >= 0; i -= 1) {
    const ch = base.charCodeAt(i);
    if (ch === 41) {
      hasAtAtDepth.push(false);
    } else if (ch === 40) {
      if (hasAtAtDepth.length > 1) {
        hasAtAtDepth.pop();
      }
      result[i] = hasAtAtDepth[hasAtAtDepth.length - 1] ? 1 : 0;
    } else if (ch === 47 || ch === 92) {
      hasAtAtDepth[hasAtAtDepth.length - 1] = false;
    } else if (ch === 64) {
      hasAtAtDepth[hasAtAtDepth.length - 1] = true;
    }
  }
  return result;
}
__name(computeHasAtAfterMatchingClose, "computeHasAtAfterMatchingClose");
function stripUserinfoFromNonUrlBase(rawBase) {
  let base = rawBase;
  const firstSlash = base.indexOf("/");
  const leadingAt = firstSlash === -1 ? base.lastIndexOf("@") : firstSlash === 0 ? -1 : base.lastIndexOf("@", firstSlash - 1);
  if (leadingAt > 0) {
    const prevIsWs = isWhitespaceChar(base, leadingAt - 1);
    const colonIdx = base.indexOf(":");
    const hasColonBeforeAt = colonIdx !== -1 && colonIdx < leadingAt;
    if (!prevIsWs || hasColonBeforeAt) {
      base = base.slice(leadingAt + 1);
    }
  }
  if (!base.includes("@") || !base.includes(":")) {
    return base;
  }
  const len = base.length;
  const { balanced: baseBalanced, lastBadCloseIdx: baseLastBadClose } = analyzeParenStructure(
    base,
    0,
    len
  );
  const hasAtAfterClose = baseBalanced && base.includes("(") ? computeHasAtAfterMatchingClose(base) : null;
  const parts = [];
  let i = 0;
  while (i < len) {
    const ch = base.charCodeAt(i);
    if (isBaseSegmentDelimiter(base, i) || ch === 40 || ch === 41) {
      parts.push(base[i]);
      i += 1;
      continue;
    }
    const segStart = i;
    const cleanParensFromHere = baseBalanced && segStart > baseLastBadClose;
    let firstColon = -1;
    let secondColon = -1;
    let lastAt = -1;
    let innerParenDepth = 0;
    let k = segStart;
    while (k < len) {
      const ck = base.charCodeAt(k);
      if (firstColon === -1) {
        if (isBaseSegmentDelimiter(base, k) || ck === 40 || ck === 41) {
          break;
        }
        if (ck === 64) {
          if (probeBoundedSchemeEnd(base, k + 1, len) !== -1) {
            k += 1;
            break;
          }
          lastAt = k;
        } else if (ck === 58) {
          firstColon = k;
        }
      } else {
        if (innerParenDepth === 0 && (ck === 47 || ck === 92)) {
          break;
        }
        if (ck === 40) {
          if (cleanParensFromHere && innerParenDepth === 0 && hasAtAfterClose !== null && hasAtAfterClose[k] === 0) {
            break;
          }
          innerParenDepth += 1;
        } else if (ck === 41) {
          if (innerParenDepth > 0) {
            innerParenDepth -= 1;
          } else if (cleanParensFromHere) {
            break;
          }
        } else if (ck === 58) {
          if (secondColon === -1) secondColon = k;
        } else if (ck === 64) {
          if (!cleanParensFromHere || innerParenDepth === 0) {
            lastAt = k;
          }
        }
      }
      k += 1;
    }
    const segEnd = k;
    if (firstColon !== -1 && lastAt > firstColon) {
      const schemeEnd = probeBoundedSchemeEnd(base, segStart, segEnd);
      if (schemeEnd === firstColon) {
        const scheme = base.slice(segStart, schemeEnd).toLowerCase();
        const hasCredColonBeforeAt = secondColon !== -1 && secondColon < lastAt;
        if (KNOWN_NON_URL_SCHEMES.has(scheme) || hasCredColonBeforeAt) {
          const preserveScoped = lastAt === schemeEnd + 1 || !hasCredColonBeforeAt && isWhitespaceChar(base, lastAt - 1);
          if (preserveScoped) {
            parts.push(base.slice(segStart, segEnd));
          } else {
            parts.push(base.slice(segStart, schemeEnd + 1), base.slice(lastAt + 1, segEnd));
          }
        } else {
          parts.push(base.slice(lastAt + 1, segEnd));
        }
      } else {
        parts.push(base.slice(lastAt + 1, segEnd));
      }
    } else {
      parts.push(base.slice(segStart, segEnd));
    }
    i = segEnd;
  }
  return parts.join("");
}
__name(stripUserinfoFromNonUrlBase, "stripUserinfoFromNonUrlBase");
function sanitizeNonNpmScheme(raw) {
  const colonIdx = raw.indexOf(":");
  if (colonIdx === -1) return raw;
  const scheme = raw.slice(0, colonIdx).toLowerCase();
  if (scheme === "npm") {
    return "npm:<redacted>";
  }
  if (colonIdx > MAX_SCHEME_LEN) {
    return "<invalid-url>";
  }
  if (raw.includes("://") || URL_SCHEMES.has(scheme)) {
    return sanitizeCanonicalUrlString(raw);
  }
  const schemePrefix = raw.slice(0, colonIdx + 1);
  const rawRest = raw.slice(colonIdx + 1);
  const qIdx = rawRest.indexOf("?");
  const hashIdx = rawRest.indexOf("#");
  let base = rawRest;
  let suffix = "";
  if (qIdx !== -1 && (hashIdx === -1 || qIdx < hashIdx)) {
    base = rawRest.slice(0, qIdx);
    suffix = "?<redacted>";
  } else if (hashIdx !== -1) {
    base = rawRest.slice(0, hashIdx);
    const frag = rawRest.slice(hashIdx + 1);
    if (GIT_SHORTHAND_SCHEMES.has(scheme) && SAFE_GIT_FRAGMENT_RE.test(frag)) {
      suffix = rawRest.slice(hashIdx);
    }
  }
  base = stripUserinfoFromNonUrlBase(base);
  return `${schemePrefix}${base}${suffix}`;
}
__name(sanitizeNonNpmScheme, "sanitizeNonNpmScheme");
function sanitizePlainRemainder(seg, start, end, remaining) {
  const chunks = [];
  const { balanced: parensBalanced, lastBadCloseIdx } = analyzeParenStructure(seg, start, end);
  let parenDepth = 0;
  let activeLimit = remaining;
  const budgetRestore = [];
  let safeHashCheckedUntil = -1;
  let j = start;
  while (j < end) {
    const ch = seg.charCodeAt(j);
    if (ch === 40) {
      parenDepth += 1;
      if (parenDepth > activeLimit) {
        chunks.push("<redacted>");
        break;
      }
      chunks.push("(");
      j += 1;
      continue;
    }
    if (ch === 41) {
      if (parenDepth > 0) {
        parenDepth -= 1;
        while (budgetRestore.length > 0 && parenDepth <= budgetRestore[budgetRestore.length - 1].restoreAtDepth) {
          activeLimit = budgetRestore.pop().prevLimit;
        }
      }
      chunks.push(")");
      j += 1;
      continue;
    }
    if (ch === 63) {
      const bound = findSafeNestedBound(seg, j + 1, end, parenDepth, parensBalanced, lastBadCloseIdx);
      chunks.push("?<redacted>");
      j = bound;
      continue;
    }
    if (ch === 35) {
      if (j < safeHashCheckedUntil) {
        chunks.push("#");
        j += 1;
        continue;
      }
      const bound = findSafeNestedBound(seg, j + 1, end, parenDepth, parensBalanced, lastBadCloseIdx);
      let unsafe = false;
      for (let k = j + 1; k < bound; k += 1) {
        const ck = seg.charCodeAt(k);
        if (ck === 61 || ck === 37 || isAsciiWhitespace2(ck) || ck > 127 && WHITESPACE_RE.test(seg[k])) {
          unsafe = true;
          break;
        }
      }
      if (unsafe) {
        j = bound;
        continue;
      }
      if (bound > safeHashCheckedUntil) {
        safeHashCheckedUntil = bound;
      }
      chunks.push("#");
      j += 1;
      continue;
    }
    if (ch === 58 && hasProtoSepAt(seg, j, end)) {
      stripTrailingSchemeChars(chunks);
      const bound = findSafeNestedBound(seg, j + 3, end, parenDepth, parensBalanced, lastBadCloseIdx);
      chunks.push("<invalid-url>");
      j = bound;
      continue;
    }
    if (isAsciiLetter(ch) && isDelimiterBoundary(seg, j, start)) {
      const colonIdx = probeBoundedSchemeEnd(seg, j, end);
      if (colonIdx !== -1) {
        const scheme = seg.slice(j, colonIdx).toLowerCase();
        if (scheme === "npm") {
          const avail = Math.max(0, activeLimit - parenDepth);
          let innerPos = j;
          let innerRem = avail;
          let overflowed = false;
          let handled = false;
          while (innerPos < end) {
            let peeled = 0;
            while (innerPos + 4 <= end && isNpmPrefixAt(seg, innerPos, end)) {
              if (peeled + 1 > innerRem) {
                const bound2 = findSafeNestedBound(
                  seg,
                  innerPos,
                  end,
                  parenDepth,
                  parensBalanced,
                  lastBadCloseIdx
                );
                chunks.push("<redacted>");
                j = bound2;
                overflowed = true;
                break;
              }
              peeled += 1;
              innerPos += 4;
            }
            if (overflowed) break;
            if (peeled > 0) {
              innerRem -= peeled;
              chunks.push("npm:".repeat(peeled));
            }
            if (innerPos >= end) {
              j = end;
              handled = true;
              break;
            }
            const innerColon = matchStandaloneSchemeEnd(seg, innerPos, end);
            if (innerColon !== -1) {
              const bound2 = findSafeNestedBound(
                seg,
                innerPos,
                end,
                parenDepth,
                parensBalanced,
                lastBadCloseIdx
              );
              chunks.push(sanitizeNonNpmScheme(seg.slice(innerPos, bound2)));
              j = bound2;
              handled = true;
              break;
            }
            const innerAt = findPackageAtIndex(seg, innerPos, end);
            if (innerAt !== -1) {
              const innerPrefix = seg.slice(innerPos, innerAt + 1);
              if (innerAt + 1 < end && isNpmPrefixAt(seg, innerAt + 1, end)) {
                if (innerRem <= 0) {
                  const bound2 = findSafeNestedBound(
                    seg,
                    innerAt + 1,
                    end,
                    parenDepth,
                    parensBalanced,
                    lastBadCloseIdx
                  );
                  chunks.push(innerPrefix, "<redacted>");
                  j = bound2;
                  overflowed = true;
                  break;
                }
                chunks.push(innerPrefix);
                innerPos = innerAt + 1;
                continue;
              }
              const innerSpecColon = matchStandaloneSchemeEnd(seg, innerAt + 1, end);
              if (innerSpecColon !== -1) {
                const bound2 = findSafeNestedBound(
                  seg,
                  innerAt + 1,
                  end,
                  parenDepth,
                  parensBalanced,
                  lastBadCloseIdx
                );
                chunks.push(innerPrefix, sanitizeNonNpmScheme(seg.slice(innerAt + 1, bound2)));
                j = bound2;
                handled = true;
                break;
              }
            }
            break;
          }
          if (overflowed || handled) {
            continue;
          }
          const peeledTotal = avail - innerRem;
          if (peeledTotal > 0) {
            budgetRestore.push({ restoreAtDepth: parenDepth - 1, prevLimit: activeLimit });
            activeLimit -= peeledTotal;
          }
          j = innerPos;
          continue;
        }
        const bound = findSafeNestedBound(
          seg,
          colonIdx + 1,
          end,
          parenDepth,
          parensBalanced,
          lastBadCloseIdx
        );
        chunks.push(sanitizeNonNpmScheme(seg.slice(j, bound)));
        j = bound;
        continue;
      }
    }
    chunks.push(seg[j]);
    j += 1;
  }
  return chunks.join("");
}
__name(sanitizePlainRemainder, "sanitizePlainRemainder");
function sanitizeNpmSpecRemainder(seg, start, end, budget, emitPeeledOnOverflow) {
  const parts = [];
  let pos = start;
  let remaining = budget;
  while (pos < end) {
    let peeledHere = 0;
    while (pos + 4 <= end && isNpmPrefixAt(seg, pos, end)) {
      if (peeledHere + 1 > remaining) {
        if (emitPeeledOnOverflow) {
          parts.push("npm:".repeat(Math.max(0, remaining)));
        }
        parts.push("<redacted>");
        return parts.join("");
      }
      peeledHere += 1;
      pos += 4;
    }
    if (peeledHere > 0) {
      remaining -= peeledHere;
      parts.push("npm:".repeat(peeledHere));
    }
    if (pos >= end) break;
    const colonIdx = matchStandaloneSchemeEnd(seg, pos, end);
    if (colonIdx !== -1) {
      parts.push(sanitizeNonNpmScheme(seg.slice(pos, end)));
      return parts.join("");
    }
    const atIdx = findPackageAtIndex(seg, pos, end);
    if (atIdx !== -1) {
      const prefix = seg.slice(pos, atIdx + 1);
      if (atIdx + 1 < end && isNpmPrefixAt(seg, atIdx + 1, end)) {
        if (remaining <= 0) {
          parts.push(prefix, "<redacted>");
          return parts.join("");
        }
        parts.push(prefix);
        pos = atIdx + 1;
        continue;
      }
      const specColonIdx = matchStandaloneSchemeEnd(seg, atIdx + 1, end);
      if (specColonIdx !== -1) {
        parts.push(prefix, sanitizeNonNpmScheme(seg.slice(atIdx + 1, end)));
        return parts.join("");
      }
    }
    parts.push(sanitizePlainRemainder(seg, pos, end, remaining));
    return parts.join("");
  }
  return parts.join("");
}
__name(sanitizeNpmSpecRemainder, "sanitizeNpmSpecRemainder");
function sanitizeSingleSegment(seg) {
  const len = seg.length;
  let lead = 0;
  while (lead < len && isWhitespaceChar(seg, lead)) {
    lead += 1;
  }
  if (lead >= len) return seg;
  const leadPrefix = lead > 0 ? seg.slice(0, lead) : "";
  let pos = lead;
  let npmCount = 0;
  while (isNpmPrefixAt(seg, pos, len)) {
    if (npmCount >= MAX_SANITIZE_NESTING) {
      return `${leadPrefix}${"npm:".repeat(MAX_SANITIZE_NESTING)}<redacted>`;
    }
    npmCount += 1;
    pos += 4;
  }
  const npmPrefix = npmCount > 0 ? "npm:".repeat(npmCount) : "";
  const standaloneColon = matchStandaloneSchemeEnd(seg, pos, len);
  if (standaloneColon !== -1) {
    return `${leadPrefix}${npmPrefix}${sanitizeNonNpmScheme(seg.slice(pos))}`;
  }
  const topAtIdx = findPackageAtIndex(seg, pos, len);
  if (topAtIdx !== -1) {
    const specStart = topAtIdx + 1;
    if (isNpmPrefixAt(seg, specStart, len)) {
      const remBudget = MAX_SANITIZE_NESTING - npmCount;
      const sanitizedSpec = sanitizeNpmSpecRemainder(seg, specStart, len, remBudget, true);
      return `${leadPrefix}${npmPrefix}${seg.slice(pos, specStart)}${sanitizedSpec}`;
    }
    const specColon = matchStandaloneSchemeEnd(seg, specStart, len);
    if (specColon !== -1) {
      return `${leadPrefix}${npmPrefix}${seg.slice(pos, specStart)}${sanitizeNonNpmScheme(seg.slice(specStart))}`;
    }
  }
  return `${leadPrefix}${npmPrefix}${sanitizePlainRemainder(seg, pos, len, MAX_SANITIZE_NESTING - npmCount)}`;
}
__name(sanitizeSingleSegment, "sanitizeSingleSegment");
function sanitizePublicIdentifier(raw) {
  if (raw.includes(">") && (raw.includes("://") || raw.includes("?") || raw.includes("#") || containsSchemeSyntax(raw))) {
    const segments = splitOverrideChainSegments(raw);
    if (segments !== null) {
      const sanitized = new Array(segments.length);
      for (let i = 0; i < segments.length; i += 1) {
        sanitized[i] = sanitizeSingleSegment(segments[i].trim());
      }
      return sanitized.join(" > ");
    }
  }
  return sanitizeSingleSegment(raw);
}
__name(sanitizePublicIdentifier, "sanitizePublicIdentifier");

// src/rules/binaries.ts
function sortFindings(findings) {
  findings.sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.changeKey, b.changeKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "")
  );
  return findings;
}
__name(sortFindings, "sortFindings");
function formatEntrySubject(entry) {
  return entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator;
}
__name(formatEntrySubject, "formatEntrySubject");
function formatBinMap(map) {
  const keys = Object.keys(map).sort(compareCodePoint);
  return keys.map((k) => `${k}=${sanitizePublicIdentifier(map[k])}`).join(", ");
}
__name(formatBinMap, "formatBinMap");
function isPresentTrue2(ev) {
  return ev.status === "present" && ev.value === true;
}
__name(isPresentTrue2, "isPresentTrue");
function isAbsentOrFalse(ev) {
  return ev.status === "absent" || ev.status === "present" && ev.value === false;
}
__name(isAbsentOrFalse, "isAbsentOrFalse");
function isBinarySource(ev) {
  return ev.status === "present" && ev.value === "binary";
}
__name(isBinarySource, "isBinarySource");
function isAbsentOrNonBinarySource(ev) {
  return ev.status === "absent" || ev.status === "present" && ev.value !== "binary";
}
__name(isAbsentOrNonBinarySource, "isAbsentOrNonBinarySource");
function evaluateLd030(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;
    for (const entry of lock.added) {
      if (entry.bin.status !== "present") continue;
      const keys = Object.keys(entry.bin.value).sort(compareCodePoint);
      if (keys.length === 0) continue;
      findings.push({
        ruleId: "LD030",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(entry)),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:bin`,
        before: null,
        after: formatBinMap(entry.bin.value),
        message: `Package introduces bin command(s): ${keys.join(", ")}.`,
        action: "Review the executable binary entries declared by this package."
      });
    }
    for (const pair of lock.modified) {
      if (pair.head.bin.status !== "present") continue;
      if (pair.base.bin.status === "unknown" || pair.base.bin.status === "unsupported") continue;
      const baseMap = pair.base.bin.status === "present" ? pair.base.bin.value : /* @__PURE__ */ Object.create(null);
      const headMap = pair.head.bin.value;
      const addedCmds = [];
      const changedCmds = [];
      for (const cmd of Object.keys(headMap).sort(compareCodePoint)) {
        if (!Object.hasOwn(baseMap, cmd)) {
          addedCmds.push(cmd);
        } else if (baseMap[cmd] !== headMap[cmd]) {
          changedCmds.push(cmd);
        }
      }
      if (addedCmds.length === 0 && changedCmds.length === 0) continue;
      const parts = [];
      if (addedCmds.length > 0) parts.push(`added ${addedCmds.join(", ")}`);
      if (changedCmds.length > 0) parts.push(`changed target for ${changedCmds.join(", ")}`);
      findings.push({
        ruleId: "LD030",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:bin`,
        before: pair.base.bin.status === "present" ? formatBinMap(pair.base.bin.value) : "absent",
        after: formatBinMap(headMap),
        message: `Bin entries updated: ${parts.join("; ")}.`,
        action: "Review the added or modified executable binary entries."
      });
    }
    for (const group of lock.ambiguousGroups) {
      const removedCounts = /* @__PURE__ */ new Map();
      const addedCounts = /* @__PURE__ */ new Map();
      for (const entry of group.removed) {
        if (entry.bin.status !== "present") continue;
        for (const cmd of Object.keys(entry.bin.value)) {
          removedCounts.set(cmd, (removedCounts.get(cmd) ?? 0) + 1);
        }
      }
      for (const entry of group.added) {
        if (entry.bin.status !== "present") continue;
        for (const cmd of Object.keys(entry.bin.value)) {
          addedCounts.set(cmd, (addedCounts.get(cmd) ?? 0) + 1);
        }
      }
      const increasedCmds = [];
      for (const [cmd, addedCount] of addedCounts.entries()) {
        const removedCount = removedCounts.get(cmd) ?? 0;
        if (addedCount > removedCount) {
          increasedCmds.push(cmd);
        }
      }
      increasedCmds.sort(compareCodePoint);
      if (increasedCmds.length === 0) continue;
      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);
      findings.push({
        ruleId: "LD030",
        severity: "medium",
        file: lock.file,
        subject: displayGroupName,
        entryKey: displayGroupName,
        changeKey: `ambig:${group.effectiveName}:bin`,
        before: increasedCmds.map((c) => `${c}:${removedCounts.get(c) ?? 0}`).join(", "),
        after: increasedCmds.map((c) => `${c}:${addedCounts.get(c) ?? 0}`).join(", "),
        message: `Bin command count increased across ambiguous entries for: ${increasedCmds.join(", ")}.`,
        action: "Review executable binary entries for this package name."
      });
    }
  }
  return sortFindings(findings);
}
__name(evaluateLd030, "evaluateLd030");
function evaluateLd031(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;
    for (const entry of lock.added) {
      if (!isPresentTrue2(entry.hasBin)) continue;
      findings.push({
        ruleId: "LD031",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(entry)),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:has-bin`,
        before: null,
        after: "hasBin: true",
        message: "Package introduces executable binary flag (hasBin: true).",
        action: "Review that this package is expected to expose executable binaries."
      });
    }
    for (const pair of lock.modified) {
      if (!isAbsentOrFalse(pair.base.hasBin) || !isPresentTrue2(pair.head.hasBin)) continue;
      findings.push({
        ruleId: "LD031",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:has-bin`,
        before: pair.base.hasBin.status === "present" ? "hasBin: false" : "absent",
        after: "hasBin: true",
        message: "Executable binary flag (hasBin: true) appeared.",
        action: "Review why this package now declares executable binaries."
      });
    }
    for (const group of lock.ambiguousGroups) {
      let removedCount = 0;
      let addedCount = 0;
      for (const entry of group.removed) {
        if (isPresentTrue2(entry.hasBin)) removedCount += 1;
      }
      for (const entry of group.added) {
        if (isPresentTrue2(entry.hasBin)) addedCount += 1;
      }
      if (addedCount <= removedCount) continue;
      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);
      findings.push({
        ruleId: "LD031",
        severity: "medium",
        file: lock.file,
        subject: displayGroupName,
        entryKey: displayGroupName,
        changeKey: `ambig:${group.effectiveName}:has-bin`,
        before: `hasBin count: ${removedCount}`,
        after: `hasBin count: ${addedCount}`,
        message: `Executable binary flag count increased from ${removedCount} to ${addedCount} across ambiguous entries.`,
        action: "Review executable binary declarations for this package name."
      });
    }
  }
  return sortFindings(findings);
}
__name(evaluateLd031, "evaluateLd031");
function evaluateLd032(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;
    for (const entry of lock.added) {
      if (!isBinarySource(entry.sourceKind)) continue;
      findings.push({
        ruleId: "LD032",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(entry)),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:binary-resolution`,
        before: null,
        after: "binary",
        message: "Package uses binary resolution source.",
        action: "Verify the binary archive source and integrity for this package."
      });
    }
    for (const pair of lock.modified) {
      if (!isAbsentOrNonBinarySource(pair.base.sourceKind) || !isBinarySource(pair.head.sourceKind)) {
        continue;
      }
      const before = pair.base.sourceKind.status === "present" ? pair.base.sourceKind.value : "absent";
      findings.push({
        ruleId: "LD032",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:binary-resolution`,
        before,
        after: "binary",
        message: `Package resolution source switched from ${before} to binary.`,
        action: "Verify the switch to binary resolution and confirm archive integrity."
      });
    }
    for (const group of lock.ambiguousGroups) {
      let removedCount = 0;
      let addedCount = 0;
      for (const entry of group.removed) {
        if (isBinarySource(entry.sourceKind)) removedCount += 1;
      }
      for (const entry of group.added) {
        if (isBinarySource(entry.sourceKind)) addedCount += 1;
      }
      if (addedCount <= removedCount) continue;
      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);
      findings.push({
        ruleId: "LD032",
        severity: "high",
        file: lock.file,
        subject: displayGroupName,
        entryKey: displayGroupName,
        changeKey: `ambig:${group.effectiveName}:binary-resolution`,
        before: `binary count: ${removedCount}`,
        after: `binary count: ${addedCount}`,
        message: `Binary resolution count increased from ${removedCount} to ${addedCount} across ambiguous entries.`,
        action: "Review binary resolution entries for this package name."
      });
    }
  }
  return sortFindings(findings);
}
__name(evaluateLd032, "evaluateLd032");
function evaluateLd040(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;
    for (const pair of lock.modified) {
      if (pair.matchLayer !== "exact") continue;
      if (pair.base.effectiveName.status !== "present" || pair.head.effectiveName.status !== "present") {
        continue;
      }
      if (pair.base.effectiveName.value === pair.head.effectiveName.value) continue;
      const displayLocator = sanitizePublicIdentifier(pair.head.locator);
      const displayBaseName = sanitizePublicIdentifier(pair.base.effectiveName.value);
      const displayHeadName = sanitizePublicIdentifier(pair.head.effectiveName.value);
      findings.push({
        ruleId: "LD040",
        severity: "high",
        file: lock.file,
        subject: displayHeadName,
        entryKey: displayLocator,
        changeKey: `pkg:${pair.head.locator}:effective-name`,
        before: displayBaseName,
        after: displayHeadName,
        message: `Effective package name changed on locator "${displayLocator}" from "${displayBaseName}" to "${displayHeadName}".`,
        action: "Confirm that this package identity change at the same install path is intended."
      });
    }
  }
  return sortFindings(findings);
}
__name(evaluateLd040, "evaluateLd040");
function evaluateLd041(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;
    for (const entry of lock.added) {
      if (entry.explicitName.status !== "present" || entry.derivedName.status !== "present") {
        continue;
      }
      if (entry.explicitName.value === entry.derivedName.value) continue;
      const displayLocator = sanitizePublicIdentifier(entry.locator);
      const displayDerived = sanitizePublicIdentifier(entry.derivedName.value);
      const displayExplicit = sanitizePublicIdentifier(entry.explicitName.value);
      findings.push({
        ruleId: "LD041",
        severity: "info",
        file: lock.file,
        subject: displayExplicit,
        entryKey: displayLocator,
        changeKey: `pkg:${entry.locator}:alias`,
        before: displayDerived,
        after: displayExplicit,
        message: `Package alias detected: install path name "${displayDerived}" resolves to explicit name "${displayExplicit}".`,
        action: "Informational: verify that the package alias is intentional."
      });
    }
  }
  return sortFindings(findings);
}
__name(evaluateLd041, "evaluateLd041");
var LD030_RULE = Object.freeze({
  id: "LD030",
  severity: "medium",
  evaluate: evaluateLd030
});
var LD031_RULE = Object.freeze({
  id: "LD031",
  severity: "medium",
  evaluate: evaluateLd031
});
var LD032_RULE = Object.freeze({
  id: "LD032",
  severity: "high",
  evaluate: evaluateLd032
});
var LD040_RULE = Object.freeze({
  id: "LD040",
  severity: "high",
  evaluate: evaluateLd040
});
var LD041_RULE = Object.freeze({
  id: "LD041",
  severity: "info",
  evaluate: evaluateLd041
});
var BINARY_RULES = Object.freeze([
  LD030_RULE,
  LD031_RULE,
  LD032_RULE,
  LD040_RULE,
  LD041_RULE
]);

// src/rules/integrity.ts
function sortFindings2(findings) {
  findings.sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.changeKey, b.changeKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "")
  );
  return findings;
}
__name(sortFindings2, "sortFindings");
function formatEntrySubject2(entry) {
  return entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator;
}
__name(formatEntrySubject2, "formatEntrySubject");
function formatSriSet(entries) {
  const sorted = [...entries].sort(
    (a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest)
  );
  return sorted.map((e) => `${e.alg}-${e.digest}`).join(" ");
}
__name(formatSriSet, "formatSriSet");
function hasNonEmptySri(ev) {
  return ev.status === "present" && ev.value.length > 0;
}
__name(hasNonEmptySri, "hasNonEmptySri");
function isAbsentOrEmptySri(ev) {
  return ev.status === "absent" || ev.status === "present" && ev.value.length === 0;
}
__name(isAbsentOrEmptySri, "isAbsentOrEmptySri");
function sameCanonicalIdentityAndUrl(base, head) {
  if (base.effectiveName.status !== "present" || head.effectiveName.status !== "present" || base.effectiveName.value !== head.effectiveName.value) {
    return false;
  }
  if (base.version.status !== "present" || head.version.status !== "present" || base.version.value !== head.version.value) {
    return false;
  }
  if (base.sourceKind.status !== "present" || head.sourceKind.status !== "present" || base.sourceKind.value !== head.sourceKind.value) {
    return false;
  }
  if (base.resolvedUrl.status === "present" && head.resolvedUrl.status === "present") {
    return base.resolvedUrl.value.scheme === head.resolvedUrl.value.scheme && base.resolvedUrl.value.hostPort === head.resolvedUrl.value.hostPort && base.resolvedUrl.value.pathQuery === head.resolvedUrl.value.pathQuery;
  }
  if (base.resolvedUrl.status === "absent" && head.resolvedUrl.status === "absent") {
    return base.sourceKind.value === "registry";
  }
  return false;
}
__name(sameCanonicalIdentityAndUrl, "sameCanonicalIdentityAndUrl");
function evaluateLd020(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (pair.base.effectiveName.status === "unknown" || pair.head.effectiveName.status === "unknown") {
        continue;
      }
      if (!hasNonEmptySri(pair.base.integrity) || !isAbsentOrEmptySri(pair.head.integrity)) {
        continue;
      }
      findings.push({
        ruleId: "LD020",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject2(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:source-integrity`,
        before: formatSriSet(pair.base.integrity.value),
        after: pair.head.integrity.status === "absent" ? "absent" : "(empty)",
        message: "Package integrity hash was removed.",
        action: "Verify why the integrity field is no longer present for this package."
      });
    }
  }
  return sortFindings2(findings);
}
__name(evaluateLd020, "evaluateLd020");
function evaluateLd021(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (pair.base.effectiveName.status === "unknown" || pair.head.effectiveName.status === "unknown") {
        continue;
      }
      if (!hasNonEmptySri(pair.base.integrity) || !hasNonEmptySri(pair.head.integrity)) continue;
      if (compareSriSets(pair.base.integrity.value, pair.head.integrity.value) !== "downgraded_to_sha1") {
        continue;
      }
      let message;
      if (sameCanonicalIdentityAndUrl(pair.base, pair.head)) {
        const sourceDesc = pair.head.resolvedUrl.status === "present" ? `identical source (${safePublicUrl(pair.head.resolvedUrl.value)})` : "identical registry package";
        message = `Integrity downgraded to sha1 only for ${sourceDesc}.`;
      } else if (pair.head.resolvedUrl.status === "present") {
        message = `Integrity downgraded from sha512 to sha1 only (${safePublicUrl(pair.head.resolvedUrl.value)}).`;
      } else {
        message = "Integrity downgraded from sha512 to sha1 only.";
      }
      findings.push({
        ruleId: "LD021",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject2(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:source-integrity`,
        before: formatSriSet(pair.base.integrity.value),
        after: formatSriSet(pair.head.integrity.value),
        message,
        action: "Confirm why stronger SHA-512 integrity hashes were removed."
      });
    }
  }
  return sortFindings2(findings);
}
__name(evaluateLd021, "evaluateLd021");
function evaluateLd022(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (!sameCanonicalIdentityAndUrl(pair.base, pair.head)) continue;
      if (!hasNonEmptySri(pair.base.integrity) || !hasNonEmptySri(pair.head.integrity)) continue;
      if (compareSriSets(pair.base.integrity.value, pair.head.integrity.value) !== "changed") {
        continue;
      }
      const sourceDesc = pair.head.resolvedUrl.status === "present" ? `identical name, version, and source (${safePublicUrl(pair.head.resolvedUrl.value)})` : "identical registry package name and version";
      findings.push({
        ruleId: "LD022",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject2(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:source-integrity`,
        before: formatSriSet(pair.base.integrity.value),
        after: formatSriSet(pair.head.integrity.value),
        message: `Integrity hash set changed for ${sourceDesc}.`,
        action: "Verify why the integrity hash changed without a name, version, or source change."
      });
    }
  }
  return sortFindings2(findings);
}
__name(evaluateLd022, "evaluateLd022");
var LD020_RULE = Object.freeze({
  id: "LD020",
  severity: "high",
  evaluate: evaluateLd020
});
var LD021_RULE = Object.freeze({
  id: "LD021",
  severity: "high",
  evaluate: evaluateLd021
});
var LD022_RULE = Object.freeze({
  id: "LD022",
  severity: "high",
  evaluate: evaluateLd022
});
var INTEGRITY_RULES = Object.freeze([
  LD020_RULE,
  LD021_RULE,
  LD022_RULE
]);

// src/rules/overrides.ts
function sortFindings3(findings) {
  findings.sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.changeKey, b.changeKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "")
  );
  return findings;
}
__name(sortFindings3, "sortFindings");
function isPresentTrue3(ev) {
  return ev.status === "present" && ev.value === true;
}
__name(isPresentTrue3, "isPresentTrue");
function isAbsentOrFalse2(ev) {
  return ev.status === "absent" || ev.status === "present" && ev.value === false;
}
__name(isAbsentOrFalse2, "isAbsentOrFalse");
function formatEntrySubject3(entry) {
  return entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator;
}
__name(formatEntrySubject3, "formatEntrySubject");
function redactTreeForDisplay(root) {
  if (typeof root === "string") return sanitizePublicIdentifier(root);
  if (root === null || typeof root !== "object") return root;
  const makeContainer = /* @__PURE__ */ __name((node, depth) => {
    if (Array.isArray(node)) {
      const target2 = new Array(node.length);
      return {
        value: target2,
        frame: { kind: "array", src: node, target: target2, depth, index: 0 }
      };
    }
    const record = node;
    const target = /* @__PURE__ */ Object.create(null);
    return {
      value: target,
      frame: {
        kind: "object",
        src: record,
        keys: Object.keys(record).sort(compareCodePoint),
        target,
        usedKeys: /* @__PURE__ */ new Map(),
        depth,
        index: 0
      }
    };
  }, "makeContainer");
  const rootContainer = makeContainer(root, 0);
  const stack = [rootContainer.frame];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    if (frame.kind === "array") {
      if (frame.index >= frame.src.length) {
        stack.pop();
        continue;
      }
      const idx = frame.index;
      frame.index += 1;
      const child = frame.src[idx];
      if (typeof child === "string") {
        frame.target[idx] = sanitizePublicIdentifier(child);
      } else if (child === null || typeof child !== "object") {
        frame.target[idx] = child;
      } else if (frame.depth >= MAX_DEPTH) {
        frame.target[idx] = "<truncated-depth>";
      } else {
        const sub = makeContainer(child, frame.depth + 1);
        frame.target[idx] = sub.value;
        stack.push(sub.frame);
      }
    } else {
      if (frame.index >= frame.keys.length) {
        stack.pop();
        continue;
      }
      const key = frame.keys[frame.index];
      frame.index += 1;
      const safeBase = sanitizePublicIdentifier(key);
      let safeKey = safeBase;
      if (Object.hasOwn(frame.target, safeKey)) {
        let suffix = (frame.usedKeys.get(safeBase) ?? 1) + 1;
        while (Object.hasOwn(frame.target, `${safeBase}#${suffix}`)) {
          suffix += 1;
        }
        frame.usedKeys.set(safeBase, suffix);
        safeKey = `${safeBase}#${suffix}`;
      } else {
        frame.usedKeys.set(safeBase, 1);
      }
      const child = frame.src[key];
      if (typeof child === "string") {
        frame.target[safeKey] = sanitizePublicIdentifier(child);
      } else if (child === null || typeof child !== "object") {
        frame.target[safeKey] = child;
      } else if (frame.depth >= MAX_DEPTH) {
        frame.target[safeKey] = "<truncated-depth>";
      } else {
        const sub = makeContainer(child, frame.depth + 1);
        frame.target[safeKey] = sub.value;
        stack.push(sub.frame);
      }
    }
  }
  return rootContainer.value;
}
__name(redactTreeForDisplay, "redactTreeForDisplay");
function formatCanonicalTree(node) {
  const redacted = redactTreeForDisplay(node);
  const res = canonicalizeNestedTree(redacted);
  return res.ok ? res.serialized : null;
}
__name(formatCanonicalTree, "formatCanonicalTree");
function evidenceStringEqual(a, b) {
  if (a.status !== b.status) return false;
  if (a.status === "present" && b.status === "present") return a.value === b.value;
  return true;
}
__name(evidenceStringEqual, "evidenceStringEqual");
function isStringEvidenceKnownComparable(a, b) {
  return (a.status === "present" || a.status === "absent") && (b.status === "present" || b.status === "absent");
}
__name(isStringEvidenceKnownComparable, "isStringEvidenceKnownComparable");
function formatPatchedEntry(entry) {
  const pathPart = entry.path.status === "present" ? `path=${sanitizePublicIdentifier(entry.path.value)}` : entry.path.status === "absent" ? "path=absent" : `path=<${entry.path.status}>`;
  if (entry.hash.status === "present") {
    return `${pathPart}, hash=${sanitizePublicIdentifier(entry.hash.value)}`;
  }
  if (entry.hash.status === "absent") {
    return pathPart;
  }
  return `${pathPart}, hash=<${entry.hash.status}>`;
}
__name(formatPatchedEntry, "formatPatchedEntry");
function evaluateLd017(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      const subject = sanitizePublicIdentifier(formatEntrySubject3(entry));
      const entryKey = sanitizePublicIdentifier(entry.locator);
      if (isPresentTrue3(entry.inBundle)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${entry.locator}:bundle`,
          before: null,
          after: "inBundle: true",
          message: "Bundled package flag introduced.",
          action: "Review why this package is marked as bundled in the lockfile."
        });
      }
      if (isPresentTrue3(entry.patched)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${entry.locator}:patched`,
          before: null,
          after: "patched: true",
          message: "Patched package flag introduced.",
          action: "Review the patch applied to this package."
        });
      }
    }
    for (const pair of lock.modified) {
      const subject = sanitizePublicIdentifier(formatEntrySubject3(pair.head));
      const entryKey = sanitizePublicIdentifier(pair.head.locator);
      if (isAbsentOrFalse2(pair.base.inBundle) && isPresentTrue3(pair.head.inBundle)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${pair.head.locator}:bundle`,
          before: pair.base.inBundle.status === "present" ? "inBundle: false" : "absent",
          after: "inBundle: true",
          message: "Bundled package flag appeared.",
          action: "Review why this package changed to bundled in the lockfile."
        });
      }
      if (isAbsentOrFalse2(pair.base.patched) && isPresentTrue3(pair.head.patched)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${pair.head.locator}:patched`,
          before: pair.base.patched.status === "present" ? "patched: false" : "absent",
          after: "patched: true",
          message: "Patched package flag appeared.",
          action: "Review the patch applied to this package."
        });
      }
    }
    for (const group of lock.ambiguousGroups) {
      let removedBundle = 0;
      let addedBundle = 0;
      let removedPatched = 0;
      let addedPatched = 0;
      for (const entry of group.removed) {
        if (isPresentTrue3(entry.inBundle)) removedBundle += 1;
        if (isPresentTrue3(entry.patched)) removedPatched += 1;
      }
      for (const entry of group.added) {
        if (isPresentTrue3(entry.inBundle)) addedBundle += 1;
        if (isPresentTrue3(entry.patched)) addedPatched += 1;
      }
      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);
      if (addedBundle > removedBundle) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject: displayGroupName,
          entryKey: displayGroupName,
          changeKey: `ambig:${group.effectiveName}:bundle`,
          before: `inBundle count: ${removedBundle}`,
          after: `inBundle count: ${addedBundle}`,
          message: `Bundled package flag count increased from ${removedBundle} to ${addedBundle} across ambiguous entries.`,
          action: "Review bundled package entries for this package name."
        });
      }
      if (addedPatched > removedPatched) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject: displayGroupName,
          entryKey: displayGroupName,
          changeKey: `ambig:${group.effectiveName}:patched`,
          before: `patched count: ${removedPatched}`,
          after: `patched count: ${addedPatched}`,
          message: `Patched package flag count increased from ${removedPatched} to ${addedPatched} across ambiguous entries.`,
          action: "Review patched package entries for this package name."
        });
      }
    }
    for (const entry of lock.pnpmPatchedAdded) {
      const displayKey = sanitizePublicIdentifier(entry.basePackageKey);
      const snapshotWord = entry.totalHeadContextCount === 1 ? "snapshot" : "snapshots";
      findings.push({
        ruleId: "LD017",
        severity: "medium",
        file: lock.file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `pnpm-patched:${entry.basePackageKey}`,
        before: null,
        after: `patched: true (${entry.totalHeadContextCount} peer ${snapshotWord})`,
        message: `Package marked patched across ${entry.totalHeadContextCount} peer ${snapshotWord} (${entry.addedContextCount} newly patched).`,
        action: "Review the patch entry and affected peer snapshot contexts."
      });
    }
  }
  return sortFindings3(findings);
}
__name(evaluateLd017, "evaluateLd017");
function compareOverridesMaps(file, source, baseEv, headEv, findings) {
  if (baseEv.status === "unknown" || headEv.status === "unknown" || baseEv.status === "unsupported" || headEv.status === "unsupported") {
    return;
  }
  if (headEv.status === "absent") return;
  const baseMap = baseEv.status === "present" ? baseEv.value : void 0;
  const headMap = headEv.value;
  const headKeys = Object.keys(headMap).sort(compareCodePoint);
  for (const key of headKeys) {
    const headVal = headMap[key];
    const headCanon = canonicalizeNestedTree(headVal);
    if (!headCanon.ok) continue;
    const displayKey = sanitizePublicIdentifier(key);
    const hasBase = baseMap !== void 0 && Object.hasOwn(baseMap, key);
    if (!hasBase) {
      const afterDisplay = formatCanonicalTree(headCanon.tree) ?? "<unserializable>";
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `overrides:${source}:${key}`,
        before: null,
        after: afterDisplay,
        message: `Override entry "${displayKey}" added in ${source}.`,
        action: "Verify that this dependency override is intended and properly scoped."
      });
      continue;
    }
    const baseVal = baseMap[key];
    const baseCanon = canonicalizeNestedTree(baseVal);
    if (!baseCanon.ok) continue;
    if (baseCanon.serialized !== headCanon.serialized) {
      const beforeDisplay = formatCanonicalTree(baseCanon.tree) ?? "<unserializable>";
      const afterDisplay = formatCanonicalTree(headCanon.tree) ?? "<unserializable>";
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `overrides:${source}:${key}`,
        before: beforeDisplay,
        after: afterDisplay,
        message: `Override entry "${displayKey}" changed in ${source}.`,
        action: "Verify that this dependency override change is intended and properly scoped."
      });
    }
  }
}
__name(compareOverridesMaps, "compareOverridesMaps");
function comparePatchedDepsMaps(file, source, baseEv, headEv, findings) {
  if (baseEv.status === "unknown" || headEv.status === "unknown" || baseEv.status === "unsupported" || headEv.status === "unsupported") {
    return;
  }
  if (headEv.status === "absent") return;
  const baseMap = baseEv.status === "present" ? baseEv.value : void 0;
  const headMap = headEv.value;
  const headKeys = Object.keys(headMap).sort(compareCodePoint);
  for (const key of headKeys) {
    const headEntry = headMap[key];
    const displayKey = sanitizePublicIdentifier(key);
    const hasBase = baseMap !== void 0 && Object.hasOwn(baseMap, key);
    if (!hasBase) {
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `patched-deps:${source}:${key}`,
        before: null,
        after: formatPatchedEntry(headEntry),
        message: `Patched dependency entry "${displayKey}" added in ${source}.`,
        action: "Review the patch file and hash referenced by this entry."
      });
      continue;
    }
    const baseEntry = baseMap[key];
    const pathChanged = isStringEvidenceKnownComparable(baseEntry.path, headEntry.path) && !evidenceStringEqual(baseEntry.path, headEntry.path);
    const hashChanged = isStringEvidenceKnownComparable(baseEntry.hash, headEntry.hash) && !evidenceStringEqual(baseEntry.hash, headEntry.hash);
    if (pathChanged || hashChanged) {
      const changedFields = pathChanged && hashChanged ? "path and hash" : pathChanged ? "path" : "hash";
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `patched-deps:${source}:${key}`,
        before: formatPatchedEntry(baseEntry),
        after: formatPatchedEntry(headEntry),
        message: `Patched dependency entry "${displayKey}" ${changedFields} changed in ${source}.`,
        action: "Review the updated patch file and hash referenced by this entry."
      });
    }
  }
}
__name(comparePatchedDepsMaps, "comparePatchedDepsMaps");
function evaluateLd018(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    compareOverridesMaps(
      lock.file,
      "lock-overrides",
      lock.overridesBase,
      lock.overridesHead,
      findings
    );
    comparePatchedDepsMaps(
      lock.file,
      "lock-patched",
      lock.patchedDependenciesBase,
      lock.patchedDependenciesHead,
      findings
    );
  }
  for (const policy of changeSet.policies) {
    if (policy.format === "pnpm-workspace") {
      compareOverridesMaps(
        policy.file,
        "pnpm-workspace-overrides",
        policy.base.overrides,
        policy.head.overrides,
        findings
      );
      comparePatchedDepsMaps(
        policy.file,
        "pnpm-workspace-patched",
        policy.base.patchedDependencies,
        policy.head.patchedDependencies,
        findings
      );
    } else if (policy.format === "package-json") {
      compareOverridesMaps(
        policy.file,
        "package-json-overrides",
        policy.base.overrides,
        policy.head.overrides,
        findings
      );
      compareOverridesMaps(
        policy.file,
        "package-json-pnpm-overrides",
        policy.base.pnpmOverrides,
        policy.head.pnpmOverrides,
        findings
      );
      comparePatchedDepsMaps(
        policy.file,
        "package-json-pnpm-patched",
        policy.base.pnpmPatchedDependencies,
        policy.head.pnpmPatchedDependencies,
        findings
      );
    }
  }
  return sortFindings3(findings);
}
__name(evaluateLd018, "evaluateLd018");
var LD017_RULE = Object.freeze({
  id: "LD017",
  severity: "medium",
  evaluate: evaluateLd017
});
var LD018_RULE = Object.freeze({
  id: "LD018",
  severity: "high",
  evaluate: evaluateLd018
});
var OVERRIDE_RULES = Object.freeze([LD017_RULE, LD018_RULE]);

// src/rules/policy.ts
var STANDALONE_SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]+:/;
var SEMVER_IDENT_RE = /^[0-9A-Za-z-]+$/;
var DIGITS_ONLY_RE2 = /^\d+$/;
var SEMVER_CORE_SEG_RE = /^(?:0|[1-9]\d*)$/;
function compareCandidateFindings(a, b) {
  return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.changeKey, b.changeKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "");
}
__name(compareCandidateFindings, "compareCandidateFindings");
function sortFindings4(findings) {
  return findings.sort(compareCandidateFindings);
}
__name(sortFindings4, "sortFindings");
function isUnreadable(ev) {
  return ev.status === "unknown" || ev.status === "unsupported";
}
__name(isUnreadable, "isUnreadable");
function isValidNpmPackageName3(name) {
  if (name.length === 0) return false;
  for (let i = 0; i < name.length; i += 1) {
    const code = name.charCodeAt(i);
    if (code <= 32 || code === 127 || code === 58) return false;
  }
  if (name.startsWith("@")) {
    const slashIdx = name.indexOf("/");
    if (slashIdx <= 1 || slashIdx === name.length - 1) return false;
    if (name.indexOf("/", slashIdx + 1) !== -1) return false;
    if (name.indexOf("@", 1) !== -1) return false;
    return true;
  }
  return !name.includes("/") && !name.includes("@");
}
__name(isValidNpmPackageName3, "isValidNpmPackageName");
function isExactSemver(versionPart) {
  if (versionPart.length === 0) return false;
  let rest = versionPart.startsWith("v") ? versionPart.slice(1) : versionPart;
  if (rest.length === 0) return false;
  const plusIdx = rest.indexOf("+");
  if (plusIdx !== -1) {
    if (rest.indexOf("+", plusIdx + 1) !== -1) return false;
    const build = rest.slice(plusIdx + 1);
    rest = rest.slice(0, plusIdx);
    if (build.length === 0) return false;
    const buildSegs = build.split(".");
    for (let i = 0; i < buildSegs.length; i += 1) {
      const seg = buildSegs[i];
      if (seg.length === 0 || !SEMVER_IDENT_RE.test(seg)) return false;
    }
  }
  const dashIdx = rest.indexOf("-");
  if (dashIdx !== -1) {
    const prerelease = rest.slice(dashIdx + 1);
    rest = rest.slice(0, dashIdx);
    if (prerelease.length === 0) return false;
    const preSegs = prerelease.split(".");
    for (let i = 0; i < preSegs.length; i += 1) {
      const seg = preSegs[i];
      if (seg.length === 0 || !SEMVER_IDENT_RE.test(seg)) return false;
      if (DIGITS_ONLY_RE2.test(seg) && seg.length > 1 && seg.startsWith("0")) {
        return false;
      }
    }
  }
  const coreSegs = rest.split(".");
  if (coreSegs.length !== 3) return false;
  for (let i = 0; i < 3; i += 1) {
    if (!SEMVER_CORE_SEG_RE.test(coreSegs[i])) return false;
  }
  return true;
}
__name(isExactSemver, "isExactSemver");
function isExactSemverPin(spec) {
  if (STANDALONE_SCHEME_RE.test(spec)) return false;
  const lastAt = spec.lastIndexOf("@");
  if (lastAt <= 0) return false;
  const namePart = spec.slice(0, lastAt);
  const versionPart = spec.slice(lastAt + 1);
  if (!isValidNpmPackageName3(namePart)) return false;
  return isExactSemver(versionPart);
}
__name(isExactSemverPin, "isExactSemverPin");
function collectAddedStringEntries(baseEv, headEv) {
  if (isUnreadable(baseEv) || isUnreadable(headEv)) return [];
  if (headEv.status !== "present") return [];
  const baseSet = new Set(baseEv.status === "present" ? baseEv.value : []);
  const seen = /* @__PURE__ */ new Set();
  const added = [];
  for (const item of headEv.value) {
    if (baseSet.has(item) || seen.has(item)) continue;
    seen.add(item);
    added.push(item);
  }
  return added;
}
__name(collectAddedStringEntries, "collectAddedStringEntries");
function evaluateLd004(changeSet) {
  const findings = [];
  for (const policy of changeSet.policies) {
    if (policy.format === "pnpm-workspace") {
      if (!isUnreadable(policy.base.allowBuilds) && !isUnreadable(policy.head.allowBuilds) && policy.head.allowBuilds.status === "present") {
        const baseMap = policy.base.allowBuilds.status === "present" ? policy.base.allowBuilds.value : null;
        const headMap = policy.head.allowBuilds.value;
        for (const key of Object.keys(headMap)) {
          if (!Object.hasOwn(headMap, key)) continue;
          const headVal = headMap[key];
          if (headVal !== true) continue;
          const baseHas = baseMap !== null && Object.hasOwn(baseMap, key);
          const baseVal = baseHas ? baseMap[key] : void 0;
          if (baseHas && baseVal !== false) continue;
          const displayKey = sanitizePublicIdentifier(key);
          findings.push({
            ruleId: "LD004",
            severity: "high",
            file: policy.file,
            subject: displayKey,
            entryKey: `allowBuilds:${displayKey}`,
            changeKey: `policy:pnpm-builds:${key}`,
            before: !baseHas ? "absent" : "false",
            after: "true",
            message: baseHas ? "Build allowlist entry enabled in allowBuilds" : "Build allowlist entry added in allowBuilds",
            action: "Review whether this package requires build scripts in pnpm-workspace.yaml."
          });
        }
      }
      const addedOnlyBuilt = collectAddedStringEntries(
        policy.base.onlyBuiltDependencies,
        policy.head.onlyBuiltDependencies
      );
      for (const pkg of addedOnlyBuilt) {
        const displayPkg = sanitizePublicIdentifier(pkg);
        findings.push({
          ruleId: "LD004",
          severity: "high",
          file: policy.file,
          subject: displayPkg,
          entryKey: `onlyBuiltDependencies:${displayPkg}`,
          changeKey: `policy:pnpm-only-built:${pkg}`,
          before: "absent",
          after: displayPkg,
          message: "Build allowlist entry added to onlyBuiltDependencies",
          action: "Review whether this package requires build scripts in pnpm-workspace.yaml."
        });
      }
    } else if (policy.format === "package-json") {
      const addedOnlyBuilt = collectAddedStringEntries(
        policy.base.pnpmOnlyBuiltDependencies,
        policy.head.pnpmOnlyBuiltDependencies
      );
      for (const pkg of addedOnlyBuilt) {
        const displayPkg = sanitizePublicIdentifier(pkg);
        findings.push({
          ruleId: "LD004",
          severity: "high",
          file: policy.file,
          subject: displayPkg,
          entryKey: `pnpm.onlyBuiltDependencies:${displayPkg}`,
          changeKey: `policy:pnpm-only-built:${pkg}`,
          before: "absent",
          after: displayPkg,
          message: "Build allowlist entry added to pnpm.onlyBuiltDependencies",
          action: "Review whether this package requires build scripts in package.json."
        });
      }
    }
  }
  return sortFindings4(findings);
}
__name(evaluateLd004, "evaluateLd004");
function evaluateLd005(changeSet) {
  const findings = [];
  for (const policy of changeSet.policies) {
    if (policy.format !== "package-json") continue;
    if (isUnreadable(policy.base.allowScripts) || isUnreadable(policy.head.allowScripts)) {
      continue;
    }
    if (policy.head.allowScripts.status !== "present") continue;
    const baseMap = policy.base.allowScripts.status === "present" ? policy.base.allowScripts.value : null;
    const headMap = policy.head.allowScripts.value;
    for (const key of Object.keys(headMap)) {
      if (!Object.hasOwn(headMap, key)) continue;
      if (headMap[key] !== true) continue;
      const baseHas = baseMap !== null && Object.hasOwn(baseMap, key);
      const baseVal = baseHas ? baseMap[key] : void 0;
      if (baseVal === true) continue;
      const pinned = isExactSemverPin(key);
      const displayKey = sanitizePublicIdentifier(key);
      const message = pinned ? baseHas ? "Script allowlist entry changed from false to true" : "Script allowlist entry added" : baseHas ? "Unpinned script allowlist entry changed from false to true (no exact version pin)" : "Unpinned script allowlist entry added (no exact version pin)";
      findings.push({
        ruleId: "LD005",
        severity: "high",
        file: policy.file,
        subject: displayKey,
        entryKey: `allowScripts:${displayKey}`,
        changeKey: `policy:allow-scripts:${key}`,
        before: !baseHas ? "absent" : "false",
        after: pinned ? "true" : "true (unpinned)",
        message,
        action: pinned ? "Review whether this package requires install scripts in package.json." : "Pin this allowScripts entry to an exact semver version (pkg@x.y.z) and verify install scripts are required."
      });
    }
  }
  return sortFindings4(findings);
}
__name(evaluateLd005, "evaluateLd005");
function evaluateLd006(changeSet) {
  const findings = [];
  for (const policy of changeSet.policies) {
    if (policy.format !== "pnpm-workspace") continue;
    const baseEv = policy.base.dangerouslyAllowAllBuilds;
    const headEv = policy.head.dangerouslyAllowAllBuilds;
    if (isUnreadable(baseEv) || isUnreadable(headEv)) continue;
    const baseOff = baseEv.status === "absent" || baseEv.status === "present" && baseEv.value === false;
    const headOn = headEv.status === "present" && headEv.value === true;
    if (!baseOff || !headOn) continue;
    const before = baseEv.status === "absent" ? "absent" : "false";
    findings.push({
      ruleId: "LD006",
      severity: "critical",
      file: policy.file,
      subject: "dangerouslyAllowAllBuilds",
      entryKey: "dangerouslyAllowAllBuilds",
      changeKey: "policy:dangerously-allow-all-builds",
      before,
      after: "true",
      message: "dangerouslyAllowAllBuilds enabled in pnpm-workspace.yaml",
      action: "Remove dangerouslyAllowAllBuilds or explicitly allowlist only required build packages."
    });
  }
  return sortFindings4(findings);
}
__name(evaluateLd006, "evaluateLd006");
function evaluateLd007(changeSet) {
  const findings = [];
  for (const policy of changeSet.policies) {
    if (policy.format !== "npmrc") continue;
    const baseEv = policy.base.ignoreScripts;
    const headEv = policy.head.ignoreScripts;
    if (isUnreadable(baseEv) || isUnreadable(headEv)) continue;
    if (baseEv.status === "present" && baseEv.value === true) {
      if (headEv.status === "present" && headEv.value === false) {
        findings.push({
          ruleId: "LD007",
          severity: "high",
          file: policy.file,
          subject: "ignore-scripts",
          entryKey: "ignore-scripts",
          changeKey: "policy:npmrc:ignore-scripts",
          before: "true",
          after: "false",
          message: "ignore-scripts changed from true to false",
          action: "Keep ignore-scripts=true enabled in .npmrc or explicitly approve required lifecycle scripts."
        });
      } else if (headEv.status === "absent") {
        findings.push({
          ruleId: "LD007",
          severity: "high",
          file: policy.file,
          subject: "ignore-scripts",
          entryKey: "ignore-scripts",
          changeKey: "policy:npmrc:ignore-scripts",
          before: "true",
          after: "absent",
          message: policy.changeKind === "deleted" ? ".npmrc with ignore-scripts=true was deleted" : "ignore-scripts=true was removed from .npmrc",
          action: "Restore ignore-scripts=true in .npmrc or explicitly approve required lifecycle scripts."
        });
      }
    } else if (baseEv.status === "absent" && headEv.status === "present" && headEv.value === false) {
      findings.push({
        ruleId: "LD007",
        severity: "high",
        file: policy.file,
        subject: "ignore-scripts",
        entryKey: "ignore-scripts",
        changeKey: "policy:npmrc:ignore-scripts",
        before: "absent",
        after: "false",
        message: "ignore-scripts explicitly set to false",
        action: "Keep ignore-scripts=true enabled in .npmrc or explicitly approve required lifecycle scripts."
      });
    }
  }
  return sortFindings4(findings);
}
__name(evaluateLd007, "evaluateLd007");
function evaluateLd008(changeSet) {
  const findings = [];
  for (const policy of changeSet.policies) {
    if (policy.format !== "pnpm-workspace") continue;
    const addedExcludes = collectAddedStringEntries(
      policy.base.trustPolicyExclude,
      policy.head.trustPolicyExclude
    );
    for (const entry of addedExcludes) {
      const displayEntry = sanitizePublicIdentifier(entry);
      findings.push({
        ruleId: "LD008",
        severity: "high",
        file: policy.file,
        subject: displayEntry,
        entryKey: `trustPolicyExclude:${displayEntry}`,
        changeKey: `policy:pnpm-trust-exclude:${entry}`,
        before: "absent",
        after: displayEntry,
        message: "Trust policy exclusion entry added to trustPolicyExclude",
        action: "Verify whether this exclusion from trustPolicy is required."
      });
    }
    const baseTrust = policy.base.trustPolicy;
    const headTrust = policy.head.trustPolicy;
    if (!isUnreadable(baseTrust) && !isUnreadable(headTrust) && baseTrust.status === "present" && baseTrust.value === "no-downgrade") {
      if (headTrust.status === "absent") {
        findings.push({
          ruleId: "LD008",
          severity: "high",
          file: policy.file,
          subject: "trustPolicy",
          entryKey: "trustPolicy",
          changeKey: "policy:pnpm-trust:trustPolicy",
          before: "no-downgrade",
          after: "absent",
          message: policy.changeKind === "deleted" ? "pnpm-workspace.yaml with trustPolicy: no-downgrade was deleted" : "trustPolicy: no-downgrade was removed",
          action: "Restore trustPolicy: no-downgrade in pnpm-workspace.yaml unless explicitly approved."
        });
      } else if (headTrust.status === "present" && headTrust.value !== "no-downgrade") {
        findings.push({
          ruleId: "LD008",
          severity: "high",
          file: policy.file,
          subject: "trustPolicy",
          entryKey: "trustPolicy",
          changeKey: "policy:pnpm-trust:trustPolicy",
          before: "no-downgrade",
          after: headTrust.value === "off" ? "off" : "<custom-value>",
          message: "trustPolicy changed from no-downgrade",
          action: "Restore trustPolicy: no-downgrade in pnpm-workspace.yaml unless explicitly approved."
        });
      }
    }
  }
  return sortFindings4(findings);
}
__name(evaluateLd008, "evaluateLd008");
function evaluateLd009(changeSet) {
  const findings = [];
  for (const policy of changeSet.policies) {
    if (policy.format !== "pnpm-workspace") continue;
    const baseAge = policy.base.minimumReleaseAge;
    const headAge = policy.head.minimumReleaseAge;
    if (isUnreadable(baseAge) || isUnreadable(headAge)) continue;
    if (baseAge.status !== "present" || baseAge.value <= 0) continue;
    if (headAge.status === "absent") {
      findings.push({
        ruleId: "LD009",
        severity: "medium",
        file: policy.file,
        subject: "minimumReleaseAge",
        entryKey: "minimumReleaseAge",
        changeKey: "policy:pnpm-release-age",
        before: String(baseAge.value),
        after: "absent",
        message: policy.changeKind === "deleted" ? "pnpm-workspace.yaml with minimumReleaseAge was deleted" : "minimumReleaseAge was removed",
        action: "Review the removal of minimumReleaseAge in pnpm-workspace.yaml."
      });
    } else if (headAge.status === "present" && headAge.value < baseAge.value) {
      findings.push({
        ruleId: "LD009",
        severity: "medium",
        file: policy.file,
        subject: "minimumReleaseAge",
        entryKey: "minimumReleaseAge",
        changeKey: "policy:pnpm-release-age",
        before: String(baseAge.value),
        after: String(headAge.value),
        message: "minimumReleaseAge was lowered",
        action: "Review the reduction of minimumReleaseAge in pnpm-workspace.yaml."
      });
    }
  }
  return sortFindings4(findings);
}
__name(evaluateLd009, "evaluateLd009");
var LD004_RULE = Object.freeze({
  id: "LD004",
  severity: "high",
  evaluate: evaluateLd004
});
var LD005_RULE = Object.freeze({
  id: "LD005",
  severity: "high",
  evaluate: evaluateLd005
});
var LD006_RULE = Object.freeze({
  id: "LD006",
  severity: "critical",
  evaluate: evaluateLd006
});
var LD007_RULE = Object.freeze({
  id: "LD007",
  severity: "high",
  evaluate: evaluateLd007
});
var LD008_RULE = Object.freeze({
  id: "LD008",
  severity: "high",
  evaluate: evaluateLd008
});
var LD009_RULE = Object.freeze({
  id: "LD009",
  severity: "medium",
  evaluate: evaluateLd009
});
var POLICY_RULES = Object.freeze([
  LD004_RULE,
  LD005_RULE,
  LD006_RULE,
  LD007_RULE,
  LD008_RULE,
  LD009_RULE
]);

// src/rules/scripts.ts
function compareCandidateFindings2(a, b) {
  return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.changeKey, b.changeKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "");
}
__name(compareCandidateFindings2, "compareCandidateFindings");
function sortFindings5(findings) {
  return findings.sort(compareCandidateFindings2);
}
__name(sortFindings5, "sortFindings");
function isAbsentOrFalse3(ev) {
  return ev.status === "absent" || ev.status === "present" && ev.value === false;
}
__name(isAbsentOrFalse3, "isAbsentOrFalse");
function isPresentTrue4(ev) {
  return ev.status === "present" && ev.value === true;
}
__name(isPresentTrue4, "isPresentTrue");
function isGitOrTarballSource(entry) {
  return entry.sourceKind.status === "present" && (entry.sourceKind.value === "git" || entry.sourceKind.value === "tarball");
}
__name(isGitOrTarballSource, "isGitOrTarballSource");
function formatPackageSubject(entry) {
  const rawName = entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator;
  const name = sanitizePublicIdentifier(rawName);
  if (entry.version.status === "present" && entry.version.value.length > 0) {
    const version = sanitizePublicIdentifier(entry.version.value);
    return `${name}@${version}`;
  }
  return name;
}
__name(formatPackageSubject, "formatPackageSubject");
function countTrueEvidence(entries, pick) {
  let trueCount = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const ev = pick(entries[i]);
    if (ev.status === "present" && ev.value === true) {
      trueCount += 1;
    }
  }
  return trueCount;
}
__name(countTrueEvidence, "countTrueEvidence");
function evaluateLd001(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;
    for (const pair of lock.modified) {
      if (!isAbsentOrFalse3(pair.base.hasInstallScript) || !isPresentTrue4(pair.head.hasInstallScript)) {
        continue;
      }
      const before = pair.base.hasInstallScript.status === "absent" ? "absent" : "false";
      const message = before === "absent" ? "Install script flag appeared on existing package" : "Install script flag changed from false to true on existing package";
      findings.push({
        ruleId: "LD001",
        severity: "high",
        file: lock.file,
        subject: formatPackageSubject(pair.head),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:script`,
        before,
        after: "true",
        message,
        action: "Review the package lifecycle script changes before approving."
      });
    }
    for (const group of lock.ambiguousGroups) {
      const removedTrue = countTrueEvidence(group.removed, (e) => e.hasInstallScript);
      const addedTrue = countTrueEvidence(group.added, (e) => e.hasInstallScript);
      if (addedTrue > removedTrue) {
        const displayName = sanitizePublicIdentifier(group.effectiveName);
        findings.push({
          ruleId: "LD001",
          severity: "high",
          file: lock.file,
          subject: displayName,
          entryKey: displayName,
          changeKey: `ambig:${group.effectiveName}:script`,
          before: String(removedTrue),
          after: String(addedTrue),
          message: "Install script flag count increased across ambiguous package group",
          action: "Inspect all changed versions of this package for newly added install scripts."
        });
      }
    }
  }
  return sortFindings5(findings);
}
__name(evaluateLd001, "evaluateLd001");
function evaluateLd002(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;
    for (const entry of lock.added) {
      if (!isPresentTrue4(entry.hasInstallScript)) continue;
      findings.push({
        ruleId: "LD002",
        severity: "medium",
        file: lock.file,
        subject: formatPackageSubject(entry),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:script`,
        before: null,
        after: "true",
        message: "Newly added package declares an install script flag",
        action: "Verify whether this new package requires install scripts to execute."
      });
    }
  }
  return sortFindings5(findings);
}
__name(evaluateLd002, "evaluateLd002");
function evaluateLd003(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;
    for (const entry of lock.added) {
      if (!isGitOrTarballSource(entry) || !isPresentTrue4(entry.prepare)) continue;
      findings.push({
        ruleId: "LD003",
        severity: "high",
        file: lock.file,
        subject: formatPackageSubject(entry),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:script`,
        before: null,
        after: "true",
        message: "Newly added pnpm package declares prepare: true",
        action: "Review the package source and confirm the prepare lifecycle script is expected."
      });
    }
    for (const pair of lock.modified) {
      if (!isGitOrTarballSource(pair.head) || !isPresentTrue4(pair.head.prepare)) {
        continue;
      }
      const before = pair.base.prepare.status === "absent" ? "absent" : pair.base.prepare.status === "present" ? pair.base.prepare.value ? "true" : "false" : null;
      const message = before === "true" ? "Changed pnpm git/tarball package carries prepare: true" : before === "false" ? "prepare flag changed from false to true on existing pnpm git/tarball package" : "prepare: true flag appeared on pnpm git/tarball package";
      findings.push({
        ruleId: "LD003",
        severity: "high",
        file: lock.file,
        subject: formatPackageSubject(pair.head),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:script`,
        before,
        after: "true",
        message,
        action: "Review the package source and confirm the prepare lifecycle script is expected."
      });
    }
    for (const group of lock.ambiguousGroups) {
      const removedTrue = countTrueEvidence(group.removed, (e) => e.prepare);
      const addedTrue = countTrueEvidence(group.added, (e) => e.prepare);
      if (addedTrue > removedTrue) {
        const displayName = sanitizePublicIdentifier(group.effectiveName);
        findings.push({
          ruleId: "LD003",
          severity: "high",
          file: lock.file,
          subject: displayName,
          entryKey: displayName,
          changeKey: `ambig:${group.effectiveName}:script`,
          before: String(removedTrue),
          after: String(addedTrue),
          message: "prepare: true flag count increased across ambiguous pnpm package group",
          action: "Inspect all changed versions of this package for newly enabled prepare scripts."
        });
      }
    }
  }
  return sortFindings5(findings);
}
__name(evaluateLd003, "evaluateLd003");
var LD001_RULE = Object.freeze({
  id: "LD001",
  severity: "high",
  evaluate: evaluateLd001
});
var LD002_RULE = Object.freeze({
  id: "LD002",
  severity: "medium",
  evaluate: evaluateLd002
});
var LD003_RULE = Object.freeze({
  id: "LD003",
  severity: "high",
  evaluate: evaluateLd003
});
var SCRIPT_RULES = Object.freeze([
  LD001_RULE,
  LD002_RULE,
  LD003_RULE
]);

// src/rules/sources.ts
var DEFAULT_NPM_REGISTRY_HOST_PORT = "registry.npmjs.org:443";
function sortCandidateFindings(findings) {
  return Object.freeze(
    findings.sort(
      (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.changeKey, b.changeKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "")
    )
  );
}
__name(sortCandidateFindings, "sortCandidateFindings");
function makeFinding(input) {
  const base = {
    ruleId: input.ruleId,
    severity: input.severity,
    file: input.file,
    subject: input.subject,
    entryKey: input.entryKey,
    changeKey: input.changeKey,
    before: input.before,
    after: input.after,
    message: input.message,
    action: input.action
  };
  if (input.allowHostTarget !== void 0) {
    return Object.freeze({ ...base, allowHostTarget: input.allowHostTarget });
  }
  return Object.freeze(base);
}
__name(makeFinding, "makeFinding");
function httpsAllowHostTarget(url) {
  return url.scheme === "https" ? url.hostPort : void 0;
}
__name(httpsAllowHostTarget, "httpsAllowHostTarget");
function isDefaultNpmRegistry(url) {
  return url.scheme === "https" && url.hostPort === DEFAULT_NPM_REGISTRY_HOST_PORT && (url.pathQuery === "/" || url.pathQuery === "");
}
__name(isDefaultNpmRegistry, "isDefaultNpmRegistry");
function sameCanonicalUrl(a, b) {
  return a.scheme === b.scheme && a.hostPort === b.hostPort && a.pathQuery === b.pathQuery;
}
__name(sameCanonicalUrl, "sameCanonicalUrl");
function subjectOf(entry) {
  return sanitizePublicIdentifier(
    entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator
  );
}
__name(subjectOf, "subjectOf");
function isGitHostedEntry(entry) {
  if (entry.sourceKind.status === "present" && entry.sourceKind.value === "git") {
    return true;
  }
  if (entry.gitHosted.status === "present" && entry.gitHosted.value) {
    return true;
  }
  if (entry.resolvedUrl.status === "present" && entry.resolvedUrl.value.isGitHosted) {
    return true;
  }
  return false;
}
__name(isGitHostedEntry, "isGitHostedEntry");
function isExternalSource(entry) {
  return entry.sourceKind.status === "present" && (entry.sourceKind.value === "registry" || entry.sourceKind.value === "tarball" || entry.sourceKind.value === "git");
}
__name(isExternalSource, "isExternalSource");
function isWithinRepoDirectory(entry) {
  return entry.sourceKind.status === "present" && entry.sourceKind.value === "directory" && entry.localPath.status === "present" && entry.localPath.value.kind === "within_repo";
}
__name(isWithinRepoDirectory, "isWithinRepoDirectory");
function describeBaseLocalSource(entry) {
  if (entry.localPath.status === "present") {
    if (entry.localPath.value.kind === "within_repo") {
      return sanitizePublicIdentifier(entry.localPath.value.normalizedPath);
    }
    if (entry.localPath.value.kind === "unsafe_escape") {
      return `unsafe_escape:${entry.localPath.value.reason}`;
    }
  }
  if (entry.sourceKind.status === "present") {
    return entry.sourceKind.value;
  }
  return null;
}
__name(describeBaseLocalSource, "describeBaseLocalSource");
function describeNonRegistryTarget(entry) {
  if (entry.sourceKind.status === "present" && entry.sourceKind.value === "git") {
    if (entry.resolvedUrl.status === "present") {
      return entry.resolvedUrl.value.gitRepoKey ?? safePublicUrl(entry.resolvedUrl.value);
    }
    return "git";
  }
  if (entry.resolvedUrl.status === "present") {
    return safePublicUrl(entry.resolvedUrl.value);
  }
  if (entry.sourceKind.status === "present") {
    return entry.sourceKind.value;
  }
  return "non-registry";
}
__name(describeNonRegistryTarget, "describeNonRegistryTarget");
function httpChangeDetail(base, head) {
  const headPub = safePublicUrl(head);
  if (base.status === "present" && safePublicUrl(base.value) === headPub) {
    return "HTTP resolved query parameters changed (values redacted)";
  }
  return `Package resolved URL uses insecure http:// (${headPub})`;
}
__name(httpChangeDetail, "httpChangeDetail");
function evaluateLd010(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;
    for (const pair of lock.modified) {
      if (pair.base.resolvedUrl.status !== "present" || pair.head.resolvedUrl.status !== "present") {
        continue;
      }
      const baseUrl = pair.base.resolvedUrl.value;
      const headUrl = pair.head.resolvedUrl.value;
      if (baseUrl.hostPort === headUrl.hostPort) continue;
      const subject = subjectOf(pair.head);
      const allowHostTarget = httpsAllowHostTarget(headUrl);
      findings.push(
        makeFinding({
          ruleId: "LD010",
          severity: "high",
          file: lock.file,
          subject,
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-host`,
          before: baseUrl.hostPort,
          after: headUrl.hostPort,
          message: `Resolved host changed from ${baseUrl.hostPort} to ${headUrl.hostPort}`,
          action: allowHostTarget !== void 0 ? "Confirm the new resolved host is expected, or pass --allow-host <host[:port]> for an approved HTTPS host." : "Confirm the new resolved host is expected and prefer HTTPS sources.",
          allowHostTarget
        })
      );
    }
    for (const group of lock.ambiguousGroups) {
      const removedHosts = /* @__PURE__ */ new Set();
      for (const entry of group.removed) {
        if (entry.resolvedUrl.status === "present") {
          removedHosts.add(entry.resolvedUrl.value.hostPort);
        }
      }
      const addedByHost = /* @__PURE__ */ new Map();
      for (const entry of group.added) {
        if (entry.resolvedUrl.status !== "present") continue;
        const url = entry.resolvedUrl.value;
        const list = addedByHost.get(url.hostPort);
        if (list === void 0) {
          addedByHost.set(url.hostPort, [url]);
        } else {
          list.push(url);
        }
      }
      const sortedHosts = [...addedByHost.keys()].sort(compareCodePoint);
      const removedSummary = removedHosts.size > 0 ? [...removedHosts].sort(compareCodePoint).join(", ") : null;
      for (const hostPort of sortedHosts) {
        if (removedHosts.has(hostPort)) continue;
        const urls = addedByHost.get(hostPort);
        const allHttps = urls.every((u) => u.scheme === "https");
        const allowHostTarget = allHttps ? hostPort : void 0;
        const publicName = sanitizePublicIdentifier(group.effectiveName);
        findings.push(
          makeFinding({
            ruleId: "LD010",
            severity: "high",
            file: lock.file,
            subject: publicName,
            entryKey: publicName,
            changeKey: `ambig:${group.effectiveName}:source-host:${hostPort}`,
            before: removedSummary,
            after: hostPort,
            message: `New resolved host ${hostPort} appeared across ambiguous entries for ${publicName}`,
            action: allowHostTarget !== void 0 ? "Inspect the ambiguous entries and confirm the new resolved host, or pass --allow-host <host[:port]> for an approved HTTPS host." : "Inspect the ambiguous entries and confirm the new resolved host.",
            allowHostTarget
          })
        );
      }
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd010, "evaluateLd010");
function evaluateLd011(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;
    for (const pair of lock.modified) {
      if (pair.base.sourceKind.status !== "present" || pair.base.sourceKind.value !== "registry") {
        continue;
      }
      if (pair.head.sourceKind.status !== "present" || pair.head.sourceKind.value !== "tarball") {
        continue;
      }
      const headUrl = pair.head.resolvedUrl.status === "present" ? pair.head.resolvedUrl.value : void 0;
      const subject = subjectOf(pair.head);
      const allowHostTarget = headUrl !== void 0 ? httpsAllowHostTarget(headUrl) : void 0;
      findings.push(
        makeFinding({
          ruleId: "LD011",
          severity: "high",
          file: lock.file,
          subject,
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-host`,
          before: "registry",
          after: headUrl !== void 0 ? safePublicUrl(headUrl) : "tarball",
          message: "Package source changed from registry resolution to tarball resolution",
          action: allowHostTarget !== void 0 ? "Confirm the tarball source is expected, or pass --allow-host <host[:port]> for an approved HTTPS host." : "Confirm the tarball source is expected and prefer HTTPS sources.",
          allowHostTarget
        })
      );
    }
    for (const group of lock.ambiguousGroups) {
      const removedTarballs = group.removed.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "tarball"
      );
      const addedTarballs = group.added.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "tarball"
      );
      if (addedTarballs.length <= removedTarballs.length) continue;
      let singleHttpsHost;
      let eligible = true;
      for (const entry of addedTarballs) {
        if (entry.resolvedUrl.status !== "present") {
          eligible = false;
          break;
        }
        const url = entry.resolvedUrl.value;
        if (url.scheme !== "https") {
          eligible = false;
          break;
        }
        if (singleHttpsHost === void 0) {
          singleHttpsHost = url.hostPort;
        } else if (singleHttpsHost !== url.hostPort) {
          eligible = false;
          break;
        }
      }
      const allowHostTarget = eligible ? singleHttpsHost : void 0;
      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD011",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:source-tarball`,
          before: `${removedTarballs.length} tarball`,
          after: `${addedTarballs.length} tarball`,
          message: `Tarball resolution count increased across ambiguous entries for ${publicName}`,
          action: allowHostTarget !== void 0 ? "Inspect the ambiguous entries and verify the tarball source, or pass --allow-host <host[:port]> for an approved single HTTPS host." : "Inspect the ambiguous entries and verify the tarball sources.",
          allowHostTarget
        })
      );
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd011, "evaluateLd011");
function evaluateLd012(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (pair.base.sourceKind.status !== "present" || pair.base.sourceKind.value !== "registry") {
        continue;
      }
      if (pair.head.sourceKind.status !== "present" || pair.head.sourceKind.value !== "git") {
        continue;
      }
      const subject = subjectOf(pair.head);
      const after = pair.head.resolvedUrl.status === "present" ? pair.head.resolvedUrl.value.gitRepoKey ?? safePublicUrl(pair.head.resolvedUrl.value) : "git";
      findings.push(
        makeFinding({
          ruleId: "LD012",
          severity: "high",
          file: lock.file,
          subject,
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-integrity`,
          before: "registry",
          after,
          message: "Package source changed from registry to git",
          action: "Confirm that replacing the registry package with a git source is intentional."
        })
      );
    }
    for (const group of lock.ambiguousGroups) {
      const removedCount = group.removed.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "git"
      ).length;
      const addedCount = group.added.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "git"
      ).length;
      if (addedCount <= removedCount) continue;
      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD012",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:source-git`,
          before: `${removedCount} git`,
          after: `${addedCount} git`,
          message: `Git source count increased across ambiguous entries for ${publicName}`,
          action: "Inspect the ambiguous entries and confirm the git source is intentional."
        })
      );
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd012, "evaluateLd012");
function evaluateLd013(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      if (entry.localPath.status !== "present" || entry.localPath.value.kind !== "unsafe_escape") {
        continue;
      }
      const reason = entry.localPath.value.reason;
      findings.push(
        makeFinding({
          ruleId: "LD013",
          severity: "critical",
          file: lock.file,
          subject: subjectOf(entry),
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:unsafe-path`,
          before: null,
          after: `unsafe_escape:${reason}`,
          message: `Local package path escapes repository boundaries (${reason})`,
          action: "Replace the unsafe local path with a repository-relative path or registry package."
        })
      );
    }
    for (const pair of lock.modified) {
      if (pair.head.localPath.status !== "present" || pair.head.localPath.value.kind !== "unsafe_escape") {
        continue;
      }
      const reason = pair.head.localPath.value.reason;
      findings.push(
        makeFinding({
          ruleId: "LD013",
          severity: "critical",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:unsafe-path`,
          before: describeBaseLocalSource(pair.base),
          after: `unsafe_escape:${reason}`,
          message: `Local package path escapes repository boundaries (${reason})`,
          action: "Replace the unsafe local path with a repository-relative path or registry package."
        })
      );
    }
    for (const group of lock.ambiguousGroups) {
      for (const entry of group.added) {
        if (entry.localPath.status !== "present" || entry.localPath.value.kind !== "unsafe_escape") {
          continue;
        }
        const reason = entry.localPath.value.reason;
        findings.push(
          makeFinding({
            ruleId: "LD013",
            severity: "critical",
            file: lock.file,
            subject: subjectOf(entry),
            entryKey: sanitizePublicIdentifier(entry.locator),
            changeKey: `ambig:${group.effectiveName}:unsafe-path:${entry.locator}`,
            before: null,
            after: `unsafe_escape:${reason}`,
            message: `Local package path escapes repository boundaries (${reason})`,
            action: "Replace the unsafe local path with a repository-relative path or registry package."
          })
        );
      }
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd013, "evaluateLd013");
function evaluateLd014(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      if (entry.resolvedUrl.status !== "present" || entry.resolvedUrl.value.scheme !== "http") {
        continue;
      }
      const headUrl = entry.resolvedUrl.value;
      findings.push(
        makeFinding({
          ruleId: "LD014",
          severity: "high",
          file: lock.file,
          subject: subjectOf(entry),
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:http`,
          before: null,
          after: safePublicUrl(headUrl),
          message: `New package resolved URL uses insecure http:// (${safePublicUrl(headUrl)})`,
          action: "Switch the package URL to HTTPS."
        })
      );
    }
    for (const pair of lock.modified) {
      if (pair.head.resolvedUrl.status !== "present" || pair.head.resolvedUrl.value.scheme !== "http") {
        continue;
      }
      const headUrl = pair.head.resolvedUrl.value;
      if (pair.base.resolvedUrl.status === "present" && sameCanonicalUrl(pair.base.resolvedUrl.value, headUrl)) {
        continue;
      }
      findings.push(
        makeFinding({
          ruleId: "LD014",
          severity: "high",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:http`,
          before: pair.base.resolvedUrl.status === "present" ? safePublicUrl(pair.base.resolvedUrl.value) : null,
          after: safePublicUrl(headUrl),
          message: httpChangeDetail(pair.base.resolvedUrl, headUrl),
          action: "Switch the package URL to HTTPS."
        })
      );
    }
    for (const group of lock.ambiguousGroups) {
      const removedCount = group.removed.filter(
        (e) => e.resolvedUrl.status === "present" && e.resolvedUrl.value.scheme === "http"
      ).length;
      const addedCount = group.added.filter(
        (e) => e.resolvedUrl.status === "present" && e.resolvedUrl.value.scheme === "http"
      ).length;
      if (addedCount <= removedCount) continue;
      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD014",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:http`,
          before: `${removedCount} http`,
          after: `${addedCount} http`,
          message: `Insecure http:// resolved URL count increased across ambiguous entries for ${publicName}`,
          action: "Inspect the ambiguous entries and switch HTTP URLs to HTTPS."
        })
      );
    }
  }
  for (const policy of changeSet.policies) {
    if (policy.format !== "npmrc") continue;
    if (policy.head.defaultRegistry.status === "present" && policy.head.defaultRegistry.value.scheme === "http" && policy.base.defaultRegistry.status !== "unknown") {
      const headUrl = policy.head.defaultRegistry.value;
      const baseUrl = policy.base.defaultRegistry.status === "present" ? policy.base.defaultRegistry.value : void 0;
      if (baseUrl === void 0 || !sameCanonicalUrl(baseUrl, headUrl)) {
        const headPub = safePublicUrl(headUrl);
        const basePub = baseUrl !== void 0 ? safePublicUrl(baseUrl) : null;
        const msg = basePub !== null && basePub === headPub ? "Default registry HTTP query parameters changed (values redacted)" : `Registry URL uses insecure http:// (${headPub})`;
        findings.push(
          makeFinding({
            ruleId: "LD014",
            severity: "high",
            file: policy.file,
            subject: "registry",
            entryKey: "registry",
            changeKey: "policy:npmrc:http:registry",
            before: basePub,
            after: headPub,
            message: msg,
            action: "Use an HTTPS registry URL in .npmrc."
          })
        );
      }
    }
    if (policy.head.scopedRegistries.status === "present" && policy.base.scopedRegistries.status !== "unknown") {
      const baseMap = policy.base.scopedRegistries.status === "present" ? policy.base.scopedRegistries.value : null;
      const headMap = policy.head.scopedRegistries.value;
      const scopes = Object.keys(headMap).sort(compareCodePoint);
      for (const scope of scopes) {
        const headUrl = headMap[scope];
        if (headUrl.scheme !== "http") continue;
        const baseUrl = baseMap !== null && Object.hasOwn(baseMap, scope) ? baseMap[scope] : void 0;
        if (baseUrl !== void 0 && sameCanonicalUrl(baseUrl, headUrl)) continue;
        const rawEntryKey = `${scope}:registry`;
        const entryKey = sanitizePublicIdentifier(rawEntryKey);
        const headPub = safePublicUrl(headUrl);
        const basePub = baseUrl !== void 0 ? safePublicUrl(baseUrl) : null;
        const msg = basePub !== null && basePub === headPub ? `Scoped registry ${entryKey} HTTP query parameters changed (values redacted)` : `Scoped registry ${entryKey} uses insecure http:// (${headPub})`;
        findings.push(
          makeFinding({
            ruleId: "LD014",
            severity: "high",
            file: policy.file,
            subject: entryKey,
            entryKey,
            changeKey: `policy:npmrc:http:${rawEntryKey}`,
            before: basePub,
            after: headPub,
            message: msg,
            action: "Use an HTTPS registry URL in .npmrc."
          })
        );
      }
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd014, "evaluateLd014");
function evaluateRegistryChange(findings, file, entryKey, baseUrl, headUrl) {
  const changeKey = `policy:npmrc:registry:${entryKey}`;
  const publicEntryKey = sanitizePublicIdentifier(entryKey);
  if (baseUrl === void 0 && headUrl !== void 0) {
    if (isDefaultNpmRegistry(headUrl)) return;
    const allowHostTarget = httpsAllowHostTarget(headUrl);
    findings.push(
      makeFinding({
        ruleId: "LD015",
        severity: "high",
        file,
        subject: publicEntryKey,
        entryKey: publicEntryKey,
        changeKey,
        before: null,
        after: safePublicUrl(headUrl),
        message: `Custom registry configured for ${publicEntryKey}`,
        action: allowHostTarget !== void 0 ? "Confirm the registry URL is expected, or pass --allow-host <host[:port]> for an approved HTTPS host." : "Confirm the registry URL is expected and prefer HTTPS registries.",
        allowHostTarget
      })
    );
    return;
  }
  if (baseUrl !== void 0 && headUrl !== void 0) {
    if (sameCanonicalUrl(baseUrl, headUrl)) return;
    const allowHostTarget = httpsAllowHostTarget(headUrl);
    const basePub = safePublicUrl(baseUrl);
    const headPub = safePublicUrl(headUrl);
    const message = basePub === headPub ? `Registry query parameters changed for ${publicEntryKey} (values redacted)` : `Registry URL changed for ${publicEntryKey}`;
    findings.push(
      makeFinding({
        ruleId: "LD015",
        severity: "high",
        file,
        subject: publicEntryKey,
        entryKey: publicEntryKey,
        changeKey,
        before: basePub,
        after: headPub,
        message,
        action: allowHostTarget !== void 0 ? "Confirm the registry URL is expected, or pass --allow-host <host[:port]> for an approved HTTPS host." : "Confirm the registry URL is expected and prefer HTTPS registries.",
        allowHostTarget
      })
    );
    return;
  }
  if (baseUrl !== void 0 && headUrl === void 0) {
    if (isDefaultNpmRegistry(baseUrl)) return;
    findings.push(
      makeFinding({
        ruleId: "LD015",
        severity: "high",
        file,
        subject: publicEntryKey,
        entryKey: publicEntryKey,
        changeKey,
        before: safePublicUrl(baseUrl),
        after: null,
        message: `Custom registry configuration removed for ${publicEntryKey}`,
        action: "Confirm removing the custom registry configuration is intentional."
      })
    );
  }
}
__name(evaluateRegistryChange, "evaluateRegistryChange");
function evaluateLd015(changeSet) {
  const findings = [];
  for (const policy of changeSet.policies) {
    if (policy.format !== "npmrc") continue;
    if (policy.base.defaultRegistry.status !== "unknown" && policy.head.defaultRegistry.status !== "unknown") {
      const baseUrl = policy.base.defaultRegistry.status === "present" ? policy.base.defaultRegistry.value : void 0;
      const headUrl = policy.head.defaultRegistry.status === "present" ? policy.head.defaultRegistry.value : void 0;
      evaluateRegistryChange(findings, policy.file, "registry", baseUrl, headUrl);
    }
    if (policy.base.scopedRegistries.status !== "unknown" && policy.head.scopedRegistries.status !== "unknown") {
      const baseMap = policy.base.scopedRegistries.status === "present" ? policy.base.scopedRegistries.value : null;
      const headMap = policy.head.scopedRegistries.status === "present" ? policy.head.scopedRegistries.value : null;
      const scopeSet = /* @__PURE__ */ new Set();
      if (baseMap !== null) {
        for (const key of Object.keys(baseMap)) scopeSet.add(key);
      }
      if (headMap !== null) {
        for (const key of Object.keys(headMap)) scopeSet.add(key);
      }
      const sortedScopes = [...scopeSet].sort(compareCodePoint);
      for (const scope of sortedScopes) {
        const baseUrl = baseMap !== null && Object.hasOwn(baseMap, scope) ? baseMap[scope] : void 0;
        const headUrl = headMap !== null && Object.hasOwn(headMap, scope) ? headMap[scope] : void 0;
        evaluateRegistryChange(findings, policy.file, `${scope}:registry`, baseUrl, headUrl);
      }
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd015, "evaluateLd015");
function evaluateLd016(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      if (entry.sourceKind.status !== "present") continue;
      const kind = entry.sourceKind.value;
      if (kind !== "git" && kind !== "tarball") continue;
      let allowHostTarget;
      if (kind === "tarball" && entry.gitHosted.status !== "unknown" && !(entry.gitHosted.status === "present" && entry.gitHosted.value) && entry.resolvedUrl.status === "present" && entry.resolvedUrl.value.scheme === "https" && !entry.resolvedUrl.value.isGitHosted) {
        allowHostTarget = entry.resolvedUrl.value.hostPort;
      }
      const message = kind === "git" ? "New package resolves from a git source" : "New package resolves from a non-registry tarball URL";
      const action = allowHostTarget !== void 0 ? "Confirm the tarball source is expected, or pass --allow-host <host[:port]> for an approved HTTPS host." : "Confirm the new non-registry package source is intentional.";
      findings.push(
        makeFinding({
          ruleId: "LD016",
          severity: "medium",
          file: lock.file,
          subject: subjectOf(entry),
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:new-non-registry`,
          before: null,
          after: describeNonRegistryTarget(entry),
          message,
          action,
          allowHostTarget
        })
      );
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd016, "evaluateLd016");
function registryPkgMismatch(entry) {
  if (entry.resolvedUrl.status !== "present") return null;
  const url = entry.resolvedUrl.value;
  if (!url.isStandardRegistryTarball || url.registryPkg === null) return null;
  if (entry.effectiveName.status !== "present") return null;
  if (url.registryPkg === entry.effectiveName.value) return null;
  return {
    registryPkg: url.registryPkg,
    effectiveName: entry.effectiveName.value,
    publicUrl: safePublicUrl(url)
  };
}
__name(registryPkgMismatch, "registryPkgMismatch");
function evaluateLd019(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      const mismatch = registryPkgMismatch(entry);
      if (mismatch === null) continue;
      const publicEffectiveName = sanitizePublicIdentifier(mismatch.effectiveName);
      const publicRegistryPkg = sanitizePublicIdentifier(mismatch.registryPkg);
      findings.push(
        makeFinding({
          ruleId: "LD019",
          severity: "high",
          file: lock.file,
          subject: publicEffectiveName,
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:source-integrity`,
          before: null,
          after: mismatch.publicUrl,
          message: `Registry tarball package '${publicRegistryPkg}' does not match package '${publicEffectiveName}'`,
          action: "Verify why the registry tarball path does not match the declared package name."
        })
      );
    }
    for (const pair of lock.modified) {
      const reasons = [];
      let triggeredGitRepoChange = false;
      const baseUrl = pair.base.resolvedUrl.status === "present" ? pair.base.resolvedUrl.value : void 0;
      const headUrl = pair.head.resolvedUrl.status === "present" ? pair.head.resolvedUrl.value : void 0;
      if (baseUrl !== void 0 && headUrl !== void 0 && pair.base.version.status === "present" && pair.head.version.status === "present" && pair.base.version.value === pair.head.version.value && baseUrl.hostPort === headUrl.hostPort && baseUrl.pathQuery !== headUrl.pathQuery) {
        if (safePublicUrl(baseUrl) === safePublicUrl(headUrl)) {
          reasons.push("Resolved query parameters changed (values redacted)");
        } else {
          reasons.push("Resolved path or query changed on same host and version");
        }
      }
      const mismatch = registryPkgMismatch(pair.head);
      if (mismatch !== null) {
        const publicRegistryPkg = sanitizePublicIdentifier(mismatch.registryPkg);
        const publicEffectiveName = sanitizePublicIdentifier(mismatch.effectiveName);
        reasons.push(
          `Registry tarball package '${publicRegistryPkg}' does not match package '${publicEffectiveName}'`
        );
      }
      if (lock.format === "npm-v3" && baseUrl !== void 0 && baseUrl.isStandardRegistryTarball && pair.head.sourceKind.status === "present" && pair.head.sourceKind.value === "tarball" && headUrl !== void 0 && !headUrl.isStandardRegistryTarball) {
        reasons.push("Source changed from standard registry tarball to non-registry tarball");
      }
      if (isGitHostedEntry(pair.base) && isGitHostedEntry(pair.head) && baseUrl !== void 0 && headUrl !== void 0 && baseUrl.gitRepoKey !== null && headUrl.gitRepoKey !== null && baseUrl.gitRepoKey !== headUrl.gitRepoKey) {
        triggeredGitRepoChange = true;
        reasons.push("Git repository target changed");
      }
      if (reasons.length === 0) continue;
      let before;
      let after;
      if (triggeredGitRepoChange && baseUrl?.gitRepoKey != null && headUrl?.gitRepoKey != null) {
        before = baseUrl.gitRepoKey;
        after = headUrl.gitRepoKey;
      } else {
        before = baseUrl !== void 0 ? safePublicUrl(baseUrl) : null;
        after = headUrl !== void 0 ? safePublicUrl(headUrl) : null;
      }
      findings.push(
        makeFinding({
          ruleId: "LD019",
          severity: "high",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-integrity`,
          before,
          after,
          message: reasons.join("; "),
          action: "Inspect the resolved URL and verify the package source integrity change."
        })
      );
    }
    for (const group of lock.ambiguousGroups) {
      for (const entry of group.added) {
        const mismatch = registryPkgMismatch(entry);
        if (mismatch === null) continue;
        const publicEffectiveName = sanitizePublicIdentifier(mismatch.effectiveName);
        const publicRegistryPkg = sanitizePublicIdentifier(mismatch.registryPkg);
        findings.push(
          makeFinding({
            ruleId: "LD019",
            severity: "high",
            file: lock.file,
            subject: publicEffectiveName,
            entryKey: sanitizePublicIdentifier(entry.locator),
            changeKey: `ambig:${group.effectiveName}:registry-pkg-mismatch:${entry.locator}`,
            before: null,
            after: mismatch.publicUrl,
            message: `Registry tarball package '${publicRegistryPkg}' does not match package '${publicEffectiveName}'`,
            action: "Verify why the registry tarball path does not match the declared package name."
          })
        );
      }
      if (lock.format === "npm-v3") {
        const removedCount = group.removed.filter(
          (e) => e.sourceKind.status === "present" && e.sourceKind.value === "tarball" && e.resolvedUrl.status === "present" && !e.resolvedUrl.value.isStandardRegistryTarball
        ).length;
        const addedCount = group.added.filter(
          (e) => e.sourceKind.status === "present" && e.sourceKind.value === "tarball" && e.resolvedUrl.status === "present" && !e.resolvedUrl.value.isStandardRegistryTarball
        ).length;
        if (addedCount > removedCount) {
          const publicName = sanitizePublicIdentifier(group.effectiveName);
          findings.push(
            makeFinding({
              ruleId: "LD019",
              severity: "high",
              file: lock.file,
              subject: publicName,
              entryKey: publicName,
              changeKey: `ambig:${group.effectiveName}:source-tarball`,
              before: `${removedCount} tarball`,
              after: `${addedCount} tarball`,
              message: `Non-registry tarball count increased across ambiguous entries for ${publicName}`,
              action: "Inspect the ambiguous entries and verify the non-registry tarball source."
            })
          );
        }
      }
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd019, "evaluateLd019");
function evaluateLd023(changeSet) {
  const findings = [];
  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (!isExternalSource(pair.base) || !isWithinRepoDirectory(pair.head)) continue;
      if (pair.base.sourceKind.status !== "present" || pair.head.localPath.status !== "present") {
        continue;
      }
      if (pair.head.localPath.value.kind !== "within_repo") continue;
      findings.push(
        makeFinding({
          ruleId: "LD023",
          severity: "high",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-integrity`,
          before: pair.base.sourceKind.value,
          after: sanitizePublicIdentifier(pair.head.localPath.value.normalizedPath),
          message: `Package source changed from ${pair.base.sourceKind.value} to local workspace directory`,
          action: "Confirm that replacing the external package with a local directory is intentional."
        })
      );
    }
    for (const group of lock.ambiguousGroups) {
      const removedCount = group.removed.filter(isWithinRepoDirectory).length;
      const addedCount = group.added.filter(isWithinRepoDirectory).length;
      if (addedCount <= removedCount) continue;
      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD023",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:source-directory`,
          before: `${removedCount} directory`,
          after: `${addedCount} directory`,
          message: `Local workspace directory source count increased across ambiguous entries for ${publicName}`,
          action: "Inspect the ambiguous entries and confirm the local directory source is intentional."
        })
      );
    }
  }
  return sortCandidateFindings(findings);
}
__name(evaluateLd023, "evaluateLd023");
var LD010_RULE = Object.freeze({
  id: "LD010",
  severity: "high",
  evaluate: evaluateLd010
});
var LD011_RULE = Object.freeze({
  id: "LD011",
  severity: "high",
  evaluate: evaluateLd011
});
var LD012_RULE = Object.freeze({
  id: "LD012",
  severity: "high",
  evaluate: evaluateLd012
});
var LD013_RULE = Object.freeze({
  id: "LD013",
  severity: "critical",
  evaluate: evaluateLd013
});
var LD014_RULE = Object.freeze({
  id: "LD014",
  severity: "high",
  evaluate: evaluateLd014
});
var LD015_RULE = Object.freeze({
  id: "LD015",
  severity: "high",
  evaluate: evaluateLd015
});
var LD016_RULE = Object.freeze({
  id: "LD016",
  severity: "medium",
  evaluate: evaluateLd016
});
var LD019_RULE = Object.freeze({
  id: "LD019",
  severity: "high",
  evaluate: evaluateLd019
});
var LD023_RULE = Object.freeze({
  id: "LD023",
  severity: "high",
  evaluate: evaluateLd023
});
var SOURCE_RULES = Object.freeze([
  LD010_RULE,
  LD011_RULE,
  LD012_RULE,
  LD013_RULE,
  LD014_RULE,
  LD015_RULE,
  LD016_RULE,
  LD019_RULE,
  LD023_RULE
]);

// src/rules/index.ts
var combinedRules = [
  ...SCRIPT_RULES,
  ...POLICY_RULES,
  ...SOURCE_RULES,
  ...OVERRIDE_RULES,
  ...INTEGRITY_RULES,
  ...BINARY_RULES
];
combinedRules.sort((a, b) => compareCodePoint(a.id, b.id));
var RULES = Object.freeze(combinedRules);
var validIds = /* @__PURE__ */ new Set();
var ruleById = /* @__PURE__ */ new Map();
for (const rule of RULES) {
  validIds.add(rule.id);
  ruleById.set(rule.id, rule);
}
var VALID_RULE_IDS = validIds;
function compareCandidateFindings3(a, b) {
  return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.changeKey, b.changeKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "");
}
__name(compareCandidateFindings3, "compareCandidateFindings");
function evaluateAllRules(changeSet) {
  const findings = [];
  for (const rule of RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]);
    }
  }
  findings.sort(compareCandidateFindings3);
  return Object.freeze(findings);
}
__name(evaluateAllRules, "evaluateAllRules");

// src/core/scan.ts
var DEFAULT_TOOL_VERSION = "0.1.0";
var DEFAULT_OFFLINE_SCOPE = Object.freeze({
  npmV3: "npm v3 lockfile metadata (hasInstallScript, resolved, integrity, bin, inBundle) is inspected offline; registry packument install scripts are not fetched.",
  pnpmV9: "pnpm v9.0 lockfile metadata (resolution, prepare, hasBin, patched, overrides, patchedDependencies) is inspected offline; registry install scripts and binNames are not observable offline.",
  provenanceAndCve: "npm provenance attestation checks and CVE vulnerability scanning are not performed offline."
});
var ALLOW_HOST_ELIGIBLE_RULES = /* @__PURE__ */ new Set([
  "LD010",
  "LD011",
  "LD015",
  "LD016"
]);
var SECONDARY_DEDUP_RULES = /* @__PURE__ */ new Set(["LD020", "LD022"]);
var VALID_FAIL_ON_LEVELS = /* @__PURE__ */ new Set([
  "critical",
  "high",
  "medium",
  "none"
]);
var CONTROL_CHAR_RE4 = /[\x00-\x1f\x7f]/;
var WINDOWS_DRIVE_PREFIX_RE = /^[A-Za-z]:/;
var CANONICAL_TARGET_SPECS = /* @__PURE__ */ new Map([
  ["PACKAGE-LOCK.JSON", { canonicalBasename: "package-lock.json", role: "lockfile", format: "npm-v3" }],
  ["PNPM-LOCK.YAML", { canonicalBasename: "pnpm-lock.yaml", role: "lockfile", format: "pnpm-v9" }],
  ["PNPM-WORKSPACE.YAML", { canonicalBasename: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace" }],
  ["PACKAGE.JSON", { canonicalBasename: "package.json", role: "policy", format: "package-json" }],
  [".NPMRC", { canonicalBasename: ".npmrc", role: "policy", format: "npmrc" }]
]);
function exitCodeForDecision(decision) {
  switch (decision) {
    case "pass":
      return 0;
    case "block":
      return 1;
    case "error":
      return 2;
  }
}
__name(exitCodeForDecision, "exitCodeForDecision");
function makeErrorDiagnostic2(code, message, file = null, entryKey = null) {
  return Object.freeze({
    level: "error",
    code,
    file,
    entryKey,
    message
  });
}
__name(makeErrorDiagnostic2, "makeErrorDiagnostic");
function isValidIgnorePathGlob(glob) {
  if (typeof glob !== "string") return false;
  if (glob.length === 0) return false;
  if (CONTROL_CHAR_RE4.test(glob)) return false;
  if (!checkScalarBytes(glob, MAX_SCALAR_BYTES).ok) return false;
  if (glob.includes("\\")) return false;
  if (glob.startsWith("/")) return false;
  if (WINDOWS_DRIVE_PREFIX_RE.test(glob)) return false;
  const segments = glob.split("/");
  let hasMeaningfulSegment = false;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg === "..") return false;
    if (seg !== "" && seg !== ".") {
      hasMeaningfulSegment = true;
    }
  }
  return hasMeaningfulSegment;
}
__name(isValidIgnorePathGlob, "isValidIgnorePathGlob");
function validateIgnorePaths(rawIgnorePaths) {
  const valid = /* @__PURE__ */ new Set();
  const diagnostics = [];
  if (rawIgnorePaths !== void 0) {
    if (!Array.isArray(rawIgnorePaths)) {
      diagnostics.push(
        makeErrorDiagnostic2(
          "CONFIG_INVALID_IGNORE_PATH",
          "Invalid ignore-path option; expected array"
        )
      );
      return {
        list: Object.freeze([]),
        diagnostics
      };
    }
    for (let i = 0; i < rawIgnorePaths.length; i += 1) {
      const glob = rawIgnorePaths[i];
      if (!isValidIgnorePathGlob(glob)) {
        diagnostics.push(
          makeErrorDiagnostic2("CONFIG_INVALID_IGNORE_PATH", "Invalid ignore-path glob pattern")
        );
        continue;
      }
      valid.add(glob);
    }
  }
  return {
    list: Object.freeze([...valid].sort(compareCodePoint)),
    diagnostics
  };
}
__name(validateIgnorePaths, "validateIgnorePaths");
function validateScanOptions(options) {
  const diagnostics = [];
  let failOn = "high";
  if (options?.failOn !== void 0) {
    if (typeof options.failOn === "string" && VALID_FAIL_ON_LEVELS.has(options.failOn)) {
      failOn = options.failOn;
    } else {
      diagnostics.push(
        makeErrorDiagnostic2("CONFIG_INVALID_FAIL_ON", "Invalid fail-on threshold value")
      );
      failOn = "high";
    }
  }
  const allowHostsSet = /* @__PURE__ */ new Set();
  if (options?.allowHosts !== void 0) {
    if (!Array.isArray(options.allowHosts)) {
      diagnostics.push(
        makeErrorDiagnostic2(
          "CONFIG_INVALID_ALLOW_HOST",
          "Invalid allow-host option; expected array"
        )
      );
    } else {
      for (let i = 0; i < options.allowHosts.length; i += 1) {
        const raw = options.allowHosts[i];
        if (typeof raw !== "string") {
          diagnostics.push(
            makeErrorDiagnostic2("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value")
          );
          continue;
        }
        const res = canonicalizeAllowHost(raw);
        if (!res.ok) {
          diagnostics.push(
            makeErrorDiagnostic2("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value")
          );
          continue;
        }
        allowHostsSet.add(res.hostPort);
      }
    }
  }
  const ignoreRulesSet = /* @__PURE__ */ new Set();
  if (options?.ignoreRules !== void 0) {
    if (!Array.isArray(options.ignoreRules)) {
      diagnostics.push(
        makeErrorDiagnostic2(
          "CONFIG_INVALID_IGNORE_RULE",
          "Invalid ignore-rule option; expected array"
        )
      );
    } else {
      for (let i = 0; i < options.ignoreRules.length; i += 1) {
        const raw = options.ignoreRules[i];
        if (typeof raw !== "string" || !VALID_RULE_IDS.has(raw)) {
          diagnostics.push(
            makeErrorDiagnostic2("CONFIG_INVALID_IGNORE_RULE", "Invalid ignore-rule ID")
          );
          continue;
        }
        ignoreRulesSet.add(raw);
      }
    }
  }
  const ignorePathsRes = validateIgnorePaths(options?.ignorePaths);
  for (let i = 0; i < ignorePathsRes.diagnostics.length; i += 1) {
    diagnostics.push(ignorePathsRes.diagnostics[i]);
  }
  const toolVersion = typeof options?.toolVersion === "string" && options.toolVersion.length > 0 ? options.toolVersion : DEFAULT_TOOL_VERSION;
  const rawScope = options?.offlineScope ?? DEFAULT_OFFLINE_SCOPE;
  const offlineScope = Object.freeze({
    npmV3: rawScope.npmV3,
    pnpmV9: rawScope.pnpmV9,
    provenanceAndCve: rawScope.provenanceAndCve
  });
  return {
    toolVersion,
    failOn,
    allowHostsList: Object.freeze([...allowHostsSet].sort(compareCodePoint)),
    allowHostsSet,
    ignorePathsList: ignorePathsRes.list,
    ignoreRulesList: Object.freeze([...ignoreRulesSet].sort(compareCodePoint)),
    ignoreRulesSet,
    offlineScope,
    diagnostics
  };
}
__name(validateScanOptions, "validateScanOptions");
function isBlockingSeverity(severity, failOn) {
  switch (failOn) {
    case "none":
      return false;
    case "critical":
      return severity === "critical";
    case "high":
      return severity === "critical" || severity === "high";
    case "medium":
      return severity === "critical" || severity === "high" || severity === "medium";
  }
}
__name(isBlockingSeverity, "isBlockingSeverity");
function isAllowedHostTarget(target, allowHostsSet) {
  if (allowHostsSet.size === 0) return false;
  const canonical = canonicalizeAllowHost(target);
  return canonical.ok && canonical.hostPort === target && allowHostsSet.has(canonical.hostPort);
}
__name(isAllowedHostTarget, "isAllowedHostTarget");
function compareDedupCandidates(a, b) {
  const aSecondary = SECONDARY_DEDUP_RULES.has(a.ruleId) ? 1 : 0;
  const bSecondary = SECONDARY_DEDUP_RULES.has(b.ruleId) ? 1 : 0;
  return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || aSecondary - bSecondary || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "") || compareCodePoint(a.action, b.action);
}
__name(compareDedupCandidates, "compareDedupCandidates");
function compareFindings(a, b) {
  return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "") || compareCodePoint(a.action, b.action);
}
__name(compareFindings, "compareFindings");
function compareNullablePresence2(a, b) {
  if (a === null) return b === null ? 0 : -1;
  return b === null ? 1 : 0;
}
__name(compareNullablePresence2, "compareNullablePresence");
function compareDiagnostics4(a, b) {
  return DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] || compareCodePoint(a.code, b.code) || compareCodePoint(a.file ?? "", b.file ?? "") || compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") || compareCodePoint(a.message, b.message) || compareNullablePresence2(a.file, b.file) || compareNullablePresence2(a.entryKey, b.entryKey);
}
__name(compareDiagnostics4, "compareDiagnostics");
function compareScannedFiles2(a, b) {
  return compareCodePoint(a.path, b.path) || compareCodePoint(a.role, b.role) || compareCodePoint(a.changeKind, b.changeKind) || compareCodePoint(a.format, b.format);
}
__name(compareScannedFiles2, "compareScannedFiles");
function dedupAndSortDiagnostics(input) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 0; i < input.length; i += 1) {
    const d = input[i];
    const key = JSON.stringify([d.level, d.code, d.file, d.entryKey, d.message]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      Object.freeze({
        level: d.level,
        code: d.code,
        file: d.file,
        entryKey: d.entryKey,
        message: d.message
      })
    );
  }
  out.sort(compareDiagnostics4);
  return Object.freeze(out);
}
__name(dedupAndSortDiagnostics, "dedupAndSortDiagnostics");
function dedupAndSortFiles(input) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 0; i < input.length; i += 1) {
    const f = input[i];
    const key = JSON.stringify([f.path, f.role, f.changeKind, f.format]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      Object.freeze({
        path: f.path,
        role: f.role,
        format: f.format,
        changeKind: f.changeKind
      })
    );
  }
  out.sort(compareScannedFiles2);
  return Object.freeze(out);
}
__name(dedupAndSortFiles, "dedupAndSortFiles");
function evaluateChangeSetInternal(changeSet, validated, meta) {
  const candidates = evaluateAllRules(changeSet);
  const surviving = [];
  let suppressedFindingCount = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const suppressedByRule = validated.ignoreRulesSet.has(c.ruleId);
    const suppressedByHost = ALLOW_HOST_ELIGIBLE_RULES.has(c.ruleId) && c.allowHostTarget !== void 0 && isAllowedHostTarget(c.allowHostTarget, validated.allowHostsSet);
    if (suppressedByRule || suppressedByHost) {
      suppressedFindingCount += 1;
      continue;
    }
    surviving.push(c);
  }
  const groups = /* @__PURE__ */ new Map();
  for (let i = 0; i < surviving.length; i += 1) {
    const c = surviving[i];
    const groupKey = JSON.stringify([c.file, c.changeKey]);
    const list = groups.get(groupKey);
    if (list === void 0) {
      groups.set(groupKey, [c]);
    } else {
      list.push(c);
    }
  }
  const findings = [];
  for (const group of groups.values()) {
    group.sort(compareDedupCandidates);
    const primary = group[0];
    const otherRuleIdSet = /* @__PURE__ */ new Set();
    for (let i = 1; i < group.length; i += 1) {
      const ruleId = group[i].ruleId;
      if (ruleId !== primary.ruleId) {
        otherRuleIdSet.add(ruleId);
      }
    }
    const otherRuleIds = [...otherRuleIdSet].sort(compareCodePoint);
    const message = otherRuleIds.length > 0 ? `${primary.message} [merged: ${otherRuleIds.join(", ")}]` : primary.message;
    findings.push(
      Object.freeze({
        ruleId: primary.ruleId,
        severity: primary.severity,
        file: primary.file,
        subject: primary.subject,
        entryKey: primary.entryKey,
        before: primary.before,
        after: primary.after,
        message,
        action: primary.action
      })
    );
  }
  findings.sort(compareFindings);
  const frozenFindings = Object.freeze(findings);
  const bySeverityMutable = {
    critical: 0,
    high: 0,
    medium: 0,
    info: 0
  };
  let blockingCount = 0;
  let warningCount = 0;
  for (let i = 0; i < frozenFindings.length; i += 1) {
    const f = frozenFindings[i];
    bySeverityMutable[f.severity] += 1;
    if (isBlockingSeverity(f.severity, validated.failOn)) {
      blockingCount += 1;
    } else if (f.severity !== "info") {
      warningCount += 1;
    }
  }
  const combinedDiagnostics = [];
  for (let i = 0; i < changeSet.diagnostics.length; i += 1) {
    combinedDiagnostics.push(changeSet.diagnostics[i]);
  }
  for (let i = 0; i < validated.diagnostics.length; i += 1) {
    combinedDiagnostics.push(validated.diagnostics[i]);
  }
  const frozenDiagnostics = dedupAndSortDiagnostics(combinedDiagnostics);
  let diagnosticErrorCount = 0;
  for (let i = 0; i < frozenDiagnostics.length; i += 1) {
    if (frozenDiagnostics[i].level === "error") {
      diagnosticErrorCount += 1;
    }
  }
  const frozenFiles = dedupAndSortFiles(changeSet.files);
  let ignoredFilesInList = 0;
  for (let i = 0; i < frozenFiles.length; i += 1) {
    if (frozenFiles[i].changeKind === "ignored") {
      ignoredFilesInList += 1;
    }
  }
  const ignoredFileCount = Math.max(ignoredFilesInList, meta.ignoredFileCount);
  const status = diagnosticErrorCount > 0 ? "incomplete" : "complete";
  const decision = status === "incomplete" ? "error" : blockingCount > 0 ? "block" : "pass";
  const suppressions = Object.freeze({
    allowHosts: validated.allowHostsList,
    ignorePaths: validated.ignorePathsList,
    ignoreRules: validated.ignoreRulesList,
    suppressedFindingCount,
    ignoredFileCount
  });
  const summary = Object.freeze({
    blockingCount,
    warningCount,
    diagnosticErrorCount,
    bySeverity: Object.freeze(bySeverityMutable)
  });
  return Object.freeze({
    toolVersion: validated.toolVersion,
    baseCommit: meta.baseCommit,
    headCommit: meta.headCommit,
    status,
    decision,
    failOn: validated.failOn,
    summary,
    files: frozenFiles,
    findings: frozenFindings,
    diagnostics: frozenDiagnostics,
    suppressions,
    offlineScope: validated.offlineScope
  });
}
__name(evaluateChangeSetInternal, "evaluateChangeSetInternal");
function isUnsafeTargetPath(targetPath) {
  return targetPath.length === 0 || targetPath.includes("\\") || targetPath.includes("\0");
}
__name(isUnsafeTargetPath, "isUnsafeTargetPath");
function isValidLockfileFormat(format) {
  return format === "npm-v3" || format === "pnpm-v9";
}
__name(isValidLockfileFormat, "isValidLockfileFormat");
function isValidPolicyFormat(format) {
  return format === "npmrc" || format === "pnpm-workspace" || format === "package-json";
}
__name(isValidPolicyFormat, "isValidPolicyFormat");
function toSafeRole(role) {
  return role === "lockfile" || role === "policy" ? role : "lockfile";
}
__name(toSafeRole, "toSafeRole");
function toSafeFileFormat(format) {
  if (format === "npm-v3" || format === "pnpm-v9" || format === "pnpm-workspace" || format === "package-json" || format === "npmrc") {
    return format;
  }
  return "unknown";
}
__name(toSafeFileFormat, "toSafeFileFormat");
function toSafeChangeKind(changeKind) {
  if (changeKind === "diff" || changeKind === "baseline" || changeKind === "deleted" || changeKind === "ignored") {
    return changeKind;
  }
  return "diff";
}
__name(toSafeChangeKind, "toSafeChangeKind");
function addDiagnosticToIndex(index, d) {
  if (d.level !== "error") return;
  index.codes.add(d.code);
  if (d.file !== null) {
    index.files.add(d.file);
    index.codeFiles.add(JSON.stringify([d.code, d.file]));
  }
}
__name(addDiagnosticToIndex, "addDiagnosticToIndex");
function pushDiagnostic(diagnostics, index, d) {
  diagnostics.push(d);
  addDiagnosticToIndex(index, d);
}
__name(pushDiagnostic, "pushDiagnostic");
function hasErrorCode(index, code) {
  return index.codes.has(code);
}
__name(hasErrorCode, "hasErrorCode");
function hasErrorForFile(index, file) {
  return index.files.has(file);
}
__name(hasErrorForFile, "hasErrorForFile");
function hasErrorCodeForFile(index, code, file) {
  return index.codeFiles.has(JSON.stringify([code, file]));
}
__name(hasErrorCodeForFile, "hasErrorCodeForFile");
function resolveTargetSpec(p) {
  const slashBasename = p.split("/").pop() ?? "";
  let spec = CANONICAL_TARGET_SPECS.get(foldCaseForCollision(slashBasename));
  let checkBasename = slashBasename;
  if (spec === void 0 && p.includes("\\")) {
    const winBasename = p.split(/[\\/]/).pop() ?? "";
    const winSpec = CANONICAL_TARGET_SPECS.get(foldCaseForCollision(winBasename));
    if (winSpec !== void 0) {
      spec = winSpec;
      checkBasename = winBasename;
    }
  }
  return { spec, checkBasename };
}
__name(resolveTargetSpec, "resolveTargetSpec");
function resolveDeterministicFallbackMeta(spec, targetList, manifestList) {
  let role = "lockfile";
  if (spec !== void 0) {
    role = spec.role;
  } else {
    const roles = /* @__PURE__ */ new Set();
    for (let i = 0; i < targetList.length; i += 1) {
      const r = targetList[i].role;
      if (r === "lockfile" || r === "policy") roles.add(r);
    }
    for (let i = 0; i < manifestList.length; i += 1) {
      const r = manifestList[i].role;
      if (r === "lockfile" || r === "policy") roles.add(r);
    }
    if (roles.size === 1) {
      for (const r of roles) role = r;
    }
  }
  const changeKinds = /* @__PURE__ */ new Set();
  for (let i = 0; i < targetList.length; i += 1) {
    const k = targetList[i].changeKind;
    if (k === "diff" || k === "baseline" || k === "deleted") changeKinds.add(k);
  }
  for (let i = 0; i < manifestList.length; i += 1) {
    const k = manifestList[i].changeKind;
    if (k === "diff" || k === "baseline" || k === "deleted") changeKinds.add(k);
  }
  let changeKind = "diff";
  if (changeKinds.size === 1) {
    for (const k of changeKinds) changeKind = k;
  }
  return { role, changeKind };
}
__name(resolveDeterministicFallbackMeta, "resolveDeterministicFallbackMeta");
function runScan(input, options) {
  const validated = validateScanOptions(options);
  const diagnostics = [];
  const errorIndex = {
    codes: /* @__PURE__ */ new Set(),
    files: /* @__PURE__ */ new Set(),
    codeFiles: /* @__PURE__ */ new Set()
  };
  if (input.diagnostics !== void 0) {
    for (let i = 0; i < input.diagnostics.length; i += 1) {
      pushDiagnostic(diagnostics, errorIndex, input.diagnostics[i]);
    }
  }
  if (input.uninspectedFileCount !== void 0) {
    const invalidCount = !Number.isSafeInteger(input.uninspectedFileCount) || input.uninspectedFileCount < 0;
    if ((invalidCount || input.uninspectedFileCount > 0) && !hasErrorCode(errorIndex, "LIMIT_AGGREGATE_EXCEEDED")) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "LIMIT_AGGREGATE_EXCEEDED",
          "Target file scan incomplete; remaining file(s) not inspected"
        )
      );
    }
  }
  const inputFiles = input.files ?? [];
  const manifestRecordsByPath = /* @__PURE__ */ new Map();
  const manifestSeenByPath = /* @__PURE__ */ new Map();
  const conflictingPaths = /* @__PURE__ */ new Set();
  for (let i = 0; i < inputFiles.length; i += 1) {
    const f = inputFiles[i];
    let seen = manifestSeenByPath.get(f.path);
    let list = manifestRecordsByPath.get(f.path);
    if (seen === void 0 || list === void 0) {
      seen = /* @__PURE__ */ new Set();
      list = [];
      manifestSeenByPath.set(f.path, seen);
      manifestRecordsByPath.set(f.path, list);
    }
    const sig = JSON.stringify([f.role, f.format, f.changeKind]);
    if (!seen.has(sig)) {
      seen.add(sig);
      list.push(f);
    }
  }
  for (const [p, list] of manifestRecordsByPath) {
    if (list.length > 1) {
      list.sort(
        (a, b) => compareCodePoint(a.role, b.role) || compareCodePoint(a.format, b.format) || compareCodePoint(a.changeKind, b.changeKind)
      );
      conflictingPaths.add(p);
    }
  }
  const targetsByPathAll = /* @__PURE__ */ new Map();
  const duplicateTargetPaths = /* @__PURE__ */ new Set();
  const targetByPath = /* @__PURE__ */ new Map();
  for (let i = 0; i < input.targets.length; i += 1) {
    const t = input.targets[i];
    let list = targetsByPathAll.get(t.path);
    if (list === void 0) {
      list = [];
      targetsByPathAll.set(t.path, list);
    }
    list.push(t);
  }
  for (const [targetPath, list] of targetsByPathAll) {
    if (list.length === 1) {
      targetByPath.set(targetPath, list[0]);
    } else {
      duplicateTargetPaths.add(targetPath);
    }
  }
  for (const [targetPath, t] of targetByPath) {
    const manifestList = manifestRecordsByPath.get(targetPath);
    if (manifestList === void 0) continue;
    for (let i = 0; i < manifestList.length; i += 1) {
      const f = manifestList[i];
      const incompatible = f.changeKind === "ignored" || f.role !== t.role || f.format !== "unknown" && f.format !== t.format || f.changeKind !== t.changeKind;
      if (incompatible) {
        conflictingPaths.add(targetPath);
        break;
      }
    }
  }
  const allPaths = [
    .../* @__PURE__ */ new Set([
      ...targetByPath.keys(),
      ...manifestRecordsByPath.keys(),
      ...duplicateTargetPaths
    ])
  ].sort(compareCodePoint);
  const ignoreCandidateByPath = /* @__PURE__ */ new Map();
  for (let i = 0; i < allPaths.length; i += 1) {
    const p = allPaths[i];
    if (isUnsafeTargetPath(p) || duplicateTargetPaths.has(p) || conflictingPaths.has(p) || hasErrorForFile(errorIndex, p)) {
      ignoreCandidateByPath.set(p, false);
    } else if (targetByPath.has(p)) {
      ignoreCandidateByPath.set(
        p,
        validated.ignorePathsList.some((glob) => matchPosixGlob(p, glob))
      );
    } else {
      const f = manifestRecordsByPath.get(p)[0];
      ignoreCandidateByPath.set(
        p,
        f.changeKind === "ignored" || validated.ignorePathsList.some((glob) => matchPosixGlob(p, glob))
      );
    }
  }
  const foldedGroups = /* @__PURE__ */ new Map();
  for (let i = 0; i < allPaths.length; i += 1) {
    const p = allPaths[i];
    const folded = foldCaseForCollision(p);
    const isIgnoredCandidate = ignoreCandidateByPath.get(p) === true;
    let group = foldedGroups.get(folded);
    if (group === void 0) {
      group = { paths: /* @__PURE__ */ new Set(), hasNonIgnored: false };
      foldedGroups.set(folded, group);
    }
    group.paths.add(p);
    if (!isIgnoredCandidate) {
      group.hasNonIgnored = true;
    }
  }
  const reconciledFiles = [];
  const budget = new BudgetTracker();
  let lockfilesCapped = false;
  let policyFilesCapped = false;
  let bytesBudgetExceeded = false;
  let lockfileCapFile = null;
  let policyCapFile = null;
  let byteCapFile = null;
  let uninspectedLockfiles = 0;
  let uninspectedPolicies = 0;
  let uninspectedByteBudgetFiles = 0;
  const lockDeltas = [];
  const policyDeltas = [];
  for (let i = 0; i < allPaths.length; i += 1) {
    const p = allPaths[i];
    const group = foldedGroups.get(foldCaseForCollision(p));
    const isIgnoredCandidate = ignoreCandidateByPath.get(p) === true;
    if (isIgnoredCandidate && !group.hasNonIgnored) {
      const source = targetByPath.get(p) ?? manifestRecordsByPath.get(p)[0];
      reconciledFiles.push({
        path: p,
        role: toSafeRole(source.role),
        format: toSafeFileFormat(source.format),
        changeKind: "ignored"
      });
      continue;
    }
    const isUnsafe = isUnsafeTargetPath(p);
    if (isUnsafe && !hasErrorCodeForFile(errorIndex, "GIT_UNSAFE_PATH", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "GIT_UNSAFE_PATH",
          "Target path is empty or contains unsafe characters",
          p
        )
      );
    }
    const isDuplicate = duplicateTargetPaths.has(p);
    if (isDuplicate && !hasErrorCodeForFile(errorIndex, "SCAN_DUPLICATE_TARGET", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2("SCAN_DUPLICATE_TARGET", "Duplicate target path detected", p)
      );
    }
    const isConflict = conflictingPaths.has(p);
    if (isConflict && !hasErrorCodeForFile(errorIndex, "SCAN_CONFLICTING_FILE_RECORD", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "SCAN_CONFLICTING_FILE_RECORD",
          "Conflicting file metadata records for path",
          p
        )
      );
    }
    const isColliding = group.paths.size > 1;
    if (isColliding && !hasErrorCodeForFile(errorIndex, "GIT_AMBIGUOUS_PATH_CASING", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "GIT_AMBIGUOUS_PATH_CASING",
          "Target path has colliding case-insensitive path",
          p
        )
      );
    }
    const { spec, checkBasename } = resolveTargetSpec(p);
    const isNonCanonical = spec !== void 0 && checkBasename !== spec.canonicalBasename;
    if (isNonCanonical && !hasErrorCodeForFile(errorIndex, "GIT_AMBIGUOUS_PATH_CASING", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "GIT_AMBIGUOUS_PATH_CASING",
          "Target path has non-canonical casing",
          p
        )
      );
    }
    if (isUnsafe || isDuplicate || isConflict || isColliding || isNonCanonical) {
      const fallback = resolveDeterministicFallbackMeta(
        spec,
        targetsByPathAll.get(p) ?? [],
        manifestRecordsByPath.get(p) ?? []
      );
      reconciledFiles.push({
        path: p,
        role: fallback.role,
        format: "unknown",
        changeKind: fallback.changeKind
      });
      continue;
    }
    const t = targetByPath.get(p);
    if (t === void 0) {
      const f = manifestRecordsByPath.get(p)[0];
      if (hasErrorForFile(errorIndex, p)) {
        const fallback = resolveDeterministicFallbackMeta(
          spec,
          [],
          manifestRecordsByPath.get(p) ?? []
        );
        const safeFormat = toSafeFileFormat(f.format);
        const compatibleFormat = spec !== void 0 && safeFormat !== spec.format || (fallback.role === "lockfile" ? safeFormat !== "unknown" && !isValidLockfileFormat(safeFormat) : safeFormat !== "unknown" && !isValidPolicyFormat(safeFormat)) ? "unknown" : safeFormat;
        reconciledFiles.push({
          path: f.path,
          role: fallback.role,
          format: compatibleFormat,
          changeKind: fallback.changeKind
        });
        continue;
      }
      if (spec !== void 0 && (f.role !== spec.role || f.format !== spec.format)) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic2(
            "SCAN_INVALID_TARGET",
            "Manifest file role or format does not match recognized target filename",
            p
          )
        );
        reconciledFiles.push({
          path: p,
          role: spec.role,
          format: "unknown",
          changeKind: toSafeChangeKind(f.changeKind)
        });
        continue;
      }
      if (f.role === "lockfile" && f.changeKind === "deleted" && isValidLockfileFormat(f.format)) {
        if (lockfilesCapped) {
          uninspectedLockfiles += 1;
          continue;
        }
        const cap = budget.consumeLockfile();
        if (!cap.ok) {
          lockfilesCapped = true;
          lockfileCapFile = p;
          uninspectedLockfiles += 1;
          continue;
        }
        reconciledFiles.push(f);
        continue;
      }
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "SCAN_MISSING_TARGET_CONTENT",
          "Manifest file entry is missing target content for inspection",
          p
        )
      );
      reconciledFiles.push({
        path: f.path,
        role: toSafeRole(f.role),
        format: "unknown",
        changeKind: toSafeChangeKind(f.changeKind)
      });
      continue;
    }
    if (spec !== void 0 && (t.role !== spec.role || t.format !== spec.format)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "SCAN_INVALID_TARGET",
          "Target role or format does not match recognized target filename",
          t.path
        )
      );
      reconciledFiles.push({
        path: t.path,
        role: spec.role,
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind)
      });
      continue;
    }
    if (t.role === "lockfile") {
      if (lockfilesCapped) {
        uninspectedLockfiles += 1;
        continue;
      }
      const cap = budget.consumeLockfile();
      if (!cap.ok) {
        lockfilesCapped = true;
        lockfileCapFile = t.path;
        uninspectedLockfiles += 1;
        continue;
      }
    } else if (t.role === "policy") {
      if (policyFilesCapped) {
        uninspectedPolicies += 1;
        continue;
      }
      const cap = budget.consumePolicyFile();
      if (!cap.ok) {
        policyFilesCapped = true;
        policyCapFile = t.path;
        uninspectedPolicies += 1;
        continue;
      }
    } else {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "SCAN_INVALID_TARGET",
          "Invalid target role specification",
          t.path
        )
      );
      reconciledFiles.push({
        path: t.path,
        role: toSafeRole(t.role),
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind)
      });
      continue;
    }
    const baseIsValidType = t.baseText === null || typeof t.baseText === "string";
    const headIsValidType = t.headText === null || typeof t.headText === "string";
    if (!baseIsValidType || !headIsValidType) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "SCAN_INVALID_TARGET",
          "Target blob content must be a string or null",
          t.path
        )
      );
      reconciledFiles.push({
        path: t.path,
        role: t.role,
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind)
      });
      continue;
    }
    if (t.role === "lockfile") {
      if (!isValidLockfileFormat(t.format)) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic2(
            "SCAN_INVALID_TARGET",
            "Lockfile target has unsupported or mismatched format",
            t.path
          )
        );
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: "unknown",
          changeKind: toSafeChangeKind(t.changeKind)
        });
        continue;
      }
      if (t.changeKind === "deleted") {
        if (t.headText !== null) {
          pushDiagnostic(
            diagnostics,
            errorIndex,
            makeErrorDiagnostic2(
              "SCAN_INVALID_TARGET",
              "Deleted lockfile target must have null head content",
              t.path
            )
          );
          reconciledFiles.push({
            path: t.path,
            role: "lockfile",
            format: "unknown",
            changeKind: "deleted"
          });
          continue;
        }
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: t.format,
          changeKind: "deleted"
        });
        continue;
      }
      const validBaseline2 = t.changeKind === "baseline" && t.headText !== null && t.baseText === null;
      const validDiff2 = t.changeKind === "diff" && t.baseText !== null && t.headText !== null;
      if (!validBaseline2 && !validDiff2) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic2(
            "SCAN_INVALID_TARGET",
            "Lockfile target is missing required base or head content",
            t.path
          )
        );
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: "unknown",
          changeKind: toSafeChangeKind(t.changeKind)
        });
        continue;
      }
      if (bytesBudgetExceeded) {
        uninspectedByteBudgetFiles += 1;
        continue;
      }
      const baseBytes2 = t.baseText !== null ? Buffer.byteLength(t.baseText, "utf8") : 0;
      const headBytes2 = t.headText !== null ? Buffer.byteLength(t.headText, "utf8") : 0;
      if (!checkFileSize(baseBytes2, MAX_FILE_BYTES).ok || !checkFileSize(headBytes2, MAX_FILE_BYTES).ok) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic2(
            "LIMIT_FILE_TOO_LARGE",
            "Target blob exceeds maximum file size",
            t.path
          )
        );
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: t.format,
          changeKind: t.changeKind
        });
        continue;
      }
      if (!budget.consumeBytes(baseBytes2 + headBytes2).ok) {
        bytesBudgetExceeded = true;
        byteCapFile ??= t.path;
        uninspectedByteBudgetFiles += 1;
        continue;
      }
      reconciledFiles.push({
        path: t.path,
        role: "lockfile",
        format: t.format,
        changeKind: t.changeKind
      });
      const delta = t.format === "npm-v3" ? normalizeNpmPair(t.path, t.baseText, t.headText, options?.parseOptions) : normalizePnpmPair(t.path, t.baseText, t.headText, options?.parseOptions);
      lockDeltas.push(delta);
      continue;
    }
    if (!isValidPolicyFormat(t.format)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "SCAN_INVALID_TARGET",
          "Policy target has unsupported or mismatched format",
          t.path
        )
      );
      reconciledFiles.push({
        path: t.path,
        role: "policy",
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind)
      });
      continue;
    }
    const validBaseline = t.changeKind === "baseline" && t.headText !== null && t.baseText === null;
    const validDiff = t.changeKind === "diff" && t.baseText !== null && t.headText !== null;
    const validDeleted = t.changeKind === "deleted" && t.baseText !== null && t.headText === null;
    if (!validBaseline && !validDiff && !validDeleted) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "SCAN_INVALID_TARGET",
          "Policy target is missing required base or head content",
          t.path
        )
      );
      reconciledFiles.push({
        path: t.path,
        role: "policy",
        format: t.format,
        changeKind: toSafeChangeKind(t.changeKind)
      });
      continue;
    }
    if (bytesBudgetExceeded) {
      uninspectedByteBudgetFiles += 1;
      continue;
    }
    const baseBytes = t.baseText !== null ? Buffer.byteLength(t.baseText, "utf8") : 0;
    const headBytes = t.headText !== null ? Buffer.byteLength(t.headText, "utf8") : 0;
    if (!checkFileSize(baseBytes, MAX_FILE_BYTES).ok || !checkFileSize(headBytes, MAX_FILE_BYTES).ok) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic2(
          "LIMIT_FILE_TOO_LARGE",
          "Target blob exceeds maximum file size",
          t.path
        )
      );
      reconciledFiles.push({
        path: t.path,
        role: "policy",
        format: t.format,
        changeKind: t.changeKind
      });
      continue;
    }
    if (!budget.consumeBytes(baseBytes + headBytes).ok) {
      bytesBudgetExceeded = true;
      byteCapFile ??= t.path;
      uninspectedByteBudgetFiles += 1;
      continue;
    }
    reconciledFiles.push({
      path: t.path,
      role: "policy",
      format: t.format,
      changeKind: t.changeKind
    });
    const policyDelta = normalizePolicyPair(
      t.path,
      t.format,
      t.baseText,
      t.headText,
      options?.parseOptions
    );
    policyDeltas.push(policyDelta);
  }
  if (lockfilesCapped) {
    pushDiagnostic(
      diagnostics,
      errorIndex,
      makeErrorDiagnostic2(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate lockfile limit of ${MAX_LOCKFILES} exceeded; ${uninspectedLockfiles} remaining lockfile(s) not inspected`,
        lockfileCapFile
      )
    );
  }
  if (policyFilesCapped) {
    pushDiagnostic(
      diagnostics,
      errorIndex,
      makeErrorDiagnostic2(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate policy file limit of ${MAX_POLICY_FILES} exceeded; ${uninspectedPolicies} remaining policy file(s) not inspected`,
        policyCapFile
      )
    );
  }
  if (bytesBudgetExceeded) {
    pushDiagnostic(
      diagnostics,
      errorIndex,
      makeErrorDiagnostic2(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate byte budget of ${MAX_TOTAL_BYTES} bytes exceeded; ${uninspectedByteBudgetFiles} remaining target file(s) not inspected`,
        byteCapFile
      )
    );
  }
  const changeSet = buildChangeSet({
    lockDeltas,
    policyDeltas,
    files: reconciledFiles,
    diagnostics
  });
  const ignoredFileCount = changeSet.files.filter((f) => f.changeKind === "ignored").length;
  return evaluateChangeSetInternal(changeSet, validated, {
    baseCommit: input.baseCommit ?? null,
    headCommit: input.headCommit ?? null,
    ignoredFileCount
  });
}
__name(runScan, "runScan");
async function scanGitCommits(input) {
  const ignorePathsRes = validateIgnorePaths(input.ignorePaths);
  const discoverInput = {
    baseCommit: input.baseCommit,
    headCommit: input.headCommit,
    cwd: input.cwd,
    ignorePaths: ignorePathsRes.list,
    ...input.timeoutMs !== void 0 ? { timeoutMs: input.timeoutMs } : {},
    ...input.parentEnv !== void 0 ? { parentEnv: input.parentEnv } : {},
    ...input.commandRunner !== void 0 ? { commandRunner: input.commandRunner } : {}
  };
  const discovered = await discoverAndReadTargets(discoverInput);
  const scanOptions = {
    ...input.toolVersion !== void 0 ? { toolVersion: input.toolVersion } : {},
    ...input.failOn !== void 0 ? { failOn: input.failOn } : {},
    ...input.allowHosts !== void 0 ? { allowHosts: input.allowHosts } : {},
    ...input.ignorePaths !== void 0 ? { ignorePaths: input.ignorePaths } : {},
    ...input.ignoreRules !== void 0 ? { ignoreRules: input.ignoreRules } : {},
    ...input.parseOptions !== void 0 ? { parseOptions: input.parseOptions } : {},
    ...input.offlineScope !== void 0 ? { offlineScope: input.offlineScope } : {}
  };
  return runScan(
    {
      targets: discovered.targets,
      files: discovered.files,
      diagnostics: discovered.diagnostics,
      ignoredFileCount: discovered.ignoredFileCount,
      uninspectedFileCount: discovered.uninspectedFileCount,
      baseCommit: input.baseCommit,
      headCommit: input.headCommit
    },
    scanOptions
  );
}
__name(scanGitCommits, "scanGitCommits");

// src/reporters/sanitize.ts
var REDACTED_MARKER = "<redacted>";
var REDACTED_MARKER_LEN = REDACTED_MARKER.length;
var INVALID_URL_PLACEHOLDER = "<invalid-url>";
var MAX_SCHEME_LEN2 = 32;
var UNICODE_WS_RE = /\s/;
var UNICODE_WS_OR_CTRL_RE2 = /[\s\p{Cc}\p{Cf}\p{Z}]+/gu;
function isAsciiLetter2(code) {
  return code >= 65 && code <= 90 || code >= 97 && code <= 122;
}
__name(isAsciiLetter2, "isAsciiLetter");
function isSchemeChar2(code) {
  return isAsciiLetter2(code) || code >= 48 && code <= 57 || code === 43 || // +
  code === 46 || // .
  code === 45;
}
__name(isSchemeChar2, "isSchemeChar");
function isControlChar(code) {
  return code <= 31 || code === 127 || code >= 128 && code <= 159;
}
__name(isControlChar, "isControlChar");
function isControlOrWhitespaceAt(input, index) {
  const code = input.charCodeAt(index);
  return isControlChar(code) || code === 32 || code > 127 && UNICODE_WS_RE.test(input[index]);
}
__name(isControlOrWhitespaceAt, "isControlOrWhitespaceAt");
function isBidiControl(code) {
  return code === 1564 || code === 8206 || code === 8207 || code >= 8234 && code <= 8238 || code >= 8294 && code <= 8297;
}
__name(isBidiControl, "isBidiControl");
function skipCsiSequence(input, start) {
  const len = input.length;
  let j = start;
  while (j < len) {
    const code = input.charCodeAt(j);
    if (code >= 48 && code <= 63) {
      j += 1;
    } else {
      break;
    }
  }
  while (j < len) {
    const code = input.charCodeAt(j);
    if (code >= 32 && code <= 47) {
      j += 1;
    } else {
      break;
    }
  }
  if (j < len) {
    const code = input.charCodeAt(j);
    if (code >= 64 && code <= 126) {
      j += 1;
    }
  }
  return j;
}
__name(skipCsiSequence, "skipCsiSequence");
function skipStringSequence(input, start, allowBel) {
  const len = input.length;
  let j = start;
  while (j < len) {
    const code = input.charCodeAt(j);
    if (allowBel && code === 7) {
      return j + 1;
    }
    if (code === 156) {
      return j + 1;
    }
    if (code === 27 && j + 1 < len && input.charCodeAt(j + 1) === 92) {
      return j + 2;
    }
    j += 1;
  }
  return len;
}
__name(skipStringSequence, "skipStringSequence");
function stripAnsi(input) {
  const len = input.length;
  let out = "";
  let cleanStart = 0;
  let i = 0;
  while (i < len) {
    const code = input.charCodeAt(i);
    if (code === 27) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      if (i + 1 >= len) {
        i = len;
        cleanStart = len;
        break;
      }
      const next = input.charCodeAt(i + 1);
      if (next === 91) {
        i = skipCsiSequence(input, i + 2);
      } else if (next === 93) {
        i = skipStringSequence(input, i + 2, true);
      } else if (next === 80 || next === 88 || next === 94 || next === 95) {
        i = skipStringSequence(input, i + 2, false);
      } else if (next === 27) {
        i += 1;
      } else {
        let j = i + 1;
        while (j < len) {
          const c = input.charCodeAt(j);
          if (c >= 32 && c <= 47) {
            j += 1;
          } else {
            break;
          }
        }
        if (j < len) {
          const c = input.charCodeAt(j);
          if (c >= 48 && c <= 126) {
            j += 1;
          }
        }
        i = j;
      }
      cleanStart = i;
      continue;
    }
    if (code === 155) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i = skipCsiSequence(input, i + 1);
      cleanStart = i;
      continue;
    }
    if (code === 157) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i = skipStringSequence(input, i + 1, true);
      cleanStart = i;
      continue;
    }
    if (code === 144 || code === 152 || code === 158 || code === 159) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i = skipStringSequence(input, i + 1, false);
      cleanStart = i;
      continue;
    }
    i += 1;
  }
  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}
__name(stripAnsi, "stripAnsi");
function stripControlAndBidi(input, options) {
  const preserveNewlines = options?.preserveNewlines === true;
  const len = input.length;
  let out = "";
  let cleanStart = 0;
  let i = 0;
  while (i < len) {
    const code = input.charCodeAt(i);
    if (code >= 55296 && code <= 56319) {
      if (i + 1 < len) {
        const next = input.charCodeAt(i + 1);
        if (next >= 56320 && next <= 57343) {
          i += 2;
          continue;
        }
      }
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i += 1;
      cleanStart = i;
      continue;
    }
    if (code >= 56320 && code <= 57343) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i += 1;
      cleanStart = i;
      continue;
    }
    if (code === 13) {
      if (preserveNewlines) {
        i += 1;
        continue;
      }
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += " ";
      i += i + 1 < len && input.charCodeAt(i + 1) === 10 ? 2 : 1;
      cleanStart = i;
      continue;
    }
    if (code === 10) {
      if (preserveNewlines) {
        i += 1;
        continue;
      }
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += " ";
      i += 1;
      cleanStart = i;
      continue;
    }
    if (code === 9 || code === 8232 || code === 8233) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += " ";
      i += 1;
      cleanStart = i;
      continue;
    }
    if (isControlChar(code) || isBidiControl(code)) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i += 1;
      cleanStart = i;
      continue;
    }
    i += 1;
  }
  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}
__name(stripControlAndBidi, "stripControlAndBidi");
function hasOpaqueQueryInRawUrl2(rawUrl) {
  const hashFirstIdx = rawUrl.indexOf("#");
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1 || hashFirstIdx !== -1 && hashFirstIdx < qIdx) return false;
  const hashIdx = rawUrl.indexOf("#", qIdx + 1);
  const query = hashIdx === -1 ? rawUrl.slice(qIdx + 1) : rawUrl.slice(qIdx + 1, hashIdx);
  if (query.length === 0) return false;
  const parts = query.split("&");
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (part.length === 0) continue;
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) return true;
    let decoded;
    try {
      decoded = decodeURIComponent(part.slice(eqIdx + 1));
    } catch {
      return true;
    }
    const stripped = decoded.replaceAll("=", "").replace(UNICODE_WS_OR_CTRL_RE2, "");
    if (stripped.length === 0) return true;
  }
  return false;
}
__name(hasOpaqueQueryInRawUrl2, "hasOpaqueQueryInRawUrl");
function peelUrlTokenEnd(input, start, rawEnd) {
  let openParen = 0;
  let closeParen = 0;
  let openBracket = 0;
  let closeBracket = 0;
  for (let k = start; k < rawEnd; k += 1) {
    const c = input.charCodeAt(k);
    if (c === 40) openParen += 1;
    else if (c === 41) closeParen += 1;
    else if (c === 91) openBracket += 1;
    else if (c === 93) closeBracket += 1;
  }
  let end = rawEnd;
  while (end > start) {
    const c = input.charCodeAt(end - 1);
    if (c === 46 || // .
    c === 44 || // ,
    c === 59 || // ;
    c === 33 || // !
    c === 58) {
      end -= 1;
      continue;
    }
    if (c === 41 && closeParen > openParen) {
      closeParen -= 1;
      end -= 1;
      continue;
    }
    if (c === 93 && closeBracket > openBracket) {
      closeBracket -= 1;
      end -= 1;
      continue;
    }
    break;
  }
  return end;
}
__name(peelUrlTokenEnd, "peelUrlTokenEnd");
function finalizePublicUrl(url) {
  if (!url.includes("'")) {
    return checkScalarBytes(url, MAX_SCALAR_BYTES).ok ? url : INVALID_URL_PLACEHOLDER;
  }
  let quoteCount = 0;
  for (let i = 0; i < url.length; i += 1) {
    if (url.charCodeAt(i) === 39) {
      quoteCount += 1;
    }
  }
  if (Buffer.byteLength(url, "utf8") + quoteCount * 2 > MAX_SCALAR_BYTES) {
    return INVALID_URL_PLACEHOLDER;
  }
  return url.replaceAll("'", "%27");
}
__name(finalizePublicUrl, "finalizePublicUrl");
function redactUrlToken(token) {
  const hashFirstIdx = token.indexOf("#");
  const qIdx = token.indexOf("?");
  if (qIdx !== -1 && (hashFirstIdx === -1 || qIdx < hashFirstIdx)) {
    const hashAfterQ = token.indexOf("#", qIdx + 1);
    const rawQuery = hashAfterQ === -1 ? token.slice(qIdx + 1) : token.slice(qIdx + 1, hashAfterQ);
    if (rawQuery === REDACTED_MARKER) {
      const basePart = token.slice(0, qIdx);
      const baseRes = canonicalizeUrl(basePart);
      return baseRes.ok ? finalizePublicUrl(`${baseRes.value.publicUrl}?${REDACTED_MARKER}`) : INVALID_URL_PLACEHOLDER;
    }
    if (hasOpaqueQueryInRawUrl2(token)) {
      const fullRes = canonicalizeUrl(token);
      if (!fullRes.ok) return INVALID_URL_PLACEHOLDER;
      const pubQIdx = fullRes.value.publicUrl.indexOf("?");
      const basePublic = pubQIdx === -1 ? fullRes.value.publicUrl : fullRes.value.publicUrl.slice(0, pubQIdx);
      return finalizePublicUrl(`${basePublic}?${REDACTED_MARKER}`);
    }
  }
  const res = canonicalizeUrl(token);
  return res.ok ? finalizePublicUrl(res.value.publicUrl) : INVALID_URL_PLACEHOLDER;
}
__name(redactUrlToken, "redactUrlToken");
function redactEmbeddedUrls(input) {
  const len = input.length;
  let cursor = 0;
  let protoIdx = input.indexOf("://", cursor);
  if (protoIdx === -1) return input;
  let out = "";
  let cleanStart = 0;
  while (protoIdx !== -1) {
    let runStart = protoIdx;
    while (runStart > cursor && isSchemeChar2(input.charCodeAt(runStart - 1))) {
      runStart -= 1;
    }
    let tokenStart = runStart;
    while (tokenStart < protoIdx && !isAsciiLetter2(input.charCodeAt(tokenStart))) {
      tokenStart += 1;
    }
    const schemeLen = protoIdx - tokenStart;
    if (schemeLen < 2) {
      cursor = protoIdx + 3;
      protoIdx = input.indexOf("://", cursor);
      continue;
    }
    const openedByAngle = tokenStart > 0 && input.charCodeAt(tokenStart - 1) === 60;
    const openedBySingleQuote = tokenStart > 0 && input.charCodeAt(tokenStart - 1) === 39;
    let j = protoIdx + 3;
    while (j < len) {
      const c = input.charCodeAt(j);
      if (openedBySingleQuote && c === 39 || // '
      c === 34 || // "
      c === 96 || // `
      isControlOrWhitespaceAt(input, j)) {
        break;
      }
      if (openedByAngle) {
        if (c === 62) {
          break;
        }
        if (c === 60 && input.startsWith(REDACTED_MARKER, j)) {
          j += REDACTED_MARKER_LEN;
          continue;
        }
      }
      j += 1;
    }
    const rawEnd = peelUrlTokenEnd(input, tokenStart, j);
    const tokenEnd = rawEnd < protoIdx + 3 ? protoIdx + 3 : rawEnd;
    if (tokenStart > cleanStart) out += input.slice(cleanStart, tokenStart);
    out += schemeLen > MAX_SCHEME_LEN2 ? INVALID_URL_PLACEHOLDER : redactUrlToken(input.slice(tokenStart, tokenEnd));
    cleanStart = tokenEnd;
    cursor = tokenEnd;
    protoIdx = input.indexOf("://", cursor);
  }
  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}
__name(redactEmbeddedUrls, "redactEmbeddedUrls");
function sanitizePublicText(input) {
  const noAnsi = stripAnsi(input);
  const noCtrl1 = stripControlAndBidi(noAnsi, { preserveNewlines: false });
  const redacted = redactEmbeddedUrls(noCtrl1);
  return stripControlAndBidi(redacted, { preserveNewlines: false });
}
__name(sanitizePublicText, "sanitizePublicText");
function escapeAnnotationChars(input, escapePropDelims) {
  const len = input.length;
  let out = "";
  let cleanStart = 0;
  for (let i = 0; i < len; i += 1) {
    let replacement = null;
    switch (input.charCodeAt(i)) {
      case 37:
        replacement = "%25";
        break;
      case 13:
        replacement = "%0D";
        break;
      case 10:
        replacement = "%0A";
        break;
      case 58:
        if (escapePropDelims) replacement = "%3A";
        break;
      case 44:
        if (escapePropDelims) replacement = "%2C";
        break;
      default:
        break;
    }
    if (replacement !== null) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += replacement;
      cleanStart = i + 1;
    }
  }
  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}
__name(escapeAnnotationChars, "escapeAnnotationChars");
function escapeAnnotationMessage(input) {
  const noAnsi = stripAnsi(input);
  const noCtrl1 = stripControlAndBidi(noAnsi, { preserveNewlines: true });
  const redacted = redactEmbeddedUrls(noCtrl1);
  const noCtrl2 = stripControlAndBidi(redacted, { preserveNewlines: true });
  return escapeAnnotationChars(noCtrl2, false);
}
__name(escapeAnnotationMessage, "escapeAnnotationMessage");
function escapeAnnotationProperty(input) {
  const noAnsi = stripAnsi(input);
  const noCtrl1 = stripControlAndBidi(noAnsi, { preserveNewlines: true });
  const redacted = redactEmbeddedUrls(noCtrl1);
  const noCtrl2 = stripControlAndBidi(redacted, { preserveNewlines: true });
  return escapeAnnotationChars(noCtrl2, true);
}
__name(escapeAnnotationProperty, "escapeAnnotationProperty");
function escapeMarkdownLiteral(input) {
  const sanitized = sanitizePublicText(input);
  const len = sanitized.length;
  let out = "";
  let cleanStart = 0;
  for (let i = 0; i < len; i += 1) {
    let replacement = null;
    switch (sanitized.charCodeAt(i)) {
      case 92:
        replacement = "\\\\";
        break;
      case 124:
        replacement = "\\|";
        break;
      case 96:
        replacement = "\\`";
        break;
      case 38:
        replacement = "&amp;";
        break;
      case 60:
        replacement = "&lt;";
        break;
      case 62:
        replacement = "&gt;";
        break;
      case 91:
        replacement = "\\[";
        break;
      case 93:
        replacement = "\\]";
        break;
      case 40:
        replacement = "\\(";
        break;
      case 41:
        replacement = "\\)";
        break;
      case 33:
        replacement = "\\!";
        break;
      case 42:
        replacement = "\\*";
        break;
      case 95:
        replacement = "\\_";
        break;
      case 126:
        replacement = "\\~";
        break;
      case 35:
        replacement = "\\#";
        break;
      default:
        break;
    }
    if (replacement !== null) {
      if (i > cleanStart) out += sanitized.slice(cleanStart, i);
      out += replacement;
      cleanStart = i + 1;
    }
  }
  if (cleanStart === 0) return sanitized;
  if (cleanStart < len) out += sanitized.slice(cleanStart, len);
  return out;
}
__name(escapeMarkdownLiteral, "escapeMarkdownLiteral");
function isBlockingSeverity2(severity, failOn) {
  if (failOn === "none" || severity === "info") return false;
  return SEVERITY_RANK[severity] <= SEVERITY_RANK[failOn];
}
__name(isBlockingSeverity2, "isBlockingSeverity");
function exitCodeForReport(report) {
  if (report.decision === "error") return 2;
  if (report.decision === "block") return 1;
  return 0;
}
__name(exitCodeForReport, "exitCodeForReport");
function compareNullablePresence3(a, b) {
  if (a === null) return b === null ? 0 : -1;
  return b === null ? 1 : 0;
}
__name(compareNullablePresence3, "compareNullablePresence");
function compareFindingsForOutput(a, b) {
  return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || compareCodePoint(a.file, b.file) || compareCodePoint(a.ruleId, b.ruleId) || compareCodePoint(a.subject, b.subject) || compareCodePoint(a.entryKey, b.entryKey) || compareCodePoint(a.message, b.message) || compareCodePoint(a.before ?? "", b.before ?? "") || compareCodePoint(a.after ?? "", b.after ?? "") || compareCodePoint(a.action, b.action) || compareNullablePresence3(a.before, b.before) || compareNullablePresence3(a.after, b.after);
}
__name(compareFindingsForOutput, "compareFindingsForOutput");
function compareDiagnosticsForOutput(a, b) {
  return DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] || compareCodePoint(a.code, b.code) || compareCodePoint(a.file ?? "", b.file ?? "") || compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") || compareCodePoint(a.message, b.message) || compareNullablePresence3(a.file, b.file) || compareNullablePresence3(a.entryKey, b.entryKey);
}
__name(compareDiagnosticsForOutput, "compareDiagnosticsForOutput");
function compareFilesForOutput(a, b) {
  return compareCodePoint(a.path, b.path) || compareCodePoint(a.role, b.role) || compareCodePoint(a.changeKind, b.changeKind) || compareCodePoint(a.format, b.format);
}
__name(compareFilesForOutput, "compareFilesForOutput");
function sanitizeAndSortReport(report) {
  const files = report.files.map((file) => ({
    path: sanitizePublicText(file.path),
    role: file.role,
    format: file.format,
    changeKind: file.changeKind
  })).sort(compareFilesForOutput);
  const findings = report.findings.map((finding) => ({
    ruleId: sanitizePublicText(finding.ruleId),
    severity: finding.severity,
    file: sanitizePublicText(finding.file),
    subject: sanitizePublicText(finding.subject),
    entryKey: sanitizePublicText(finding.entryKey),
    before: finding.before === null ? null : sanitizePublicText(finding.before),
    after: finding.after === null ? null : sanitizePublicText(finding.after),
    message: sanitizePublicText(finding.message),
    action: sanitizePublicText(finding.action)
  })).sort(compareFindingsForOutput);
  const diagnostics = report.diagnostics.map((diag) => ({
    level: diag.level,
    code: sanitizePublicText(diag.code),
    file: diag.file === null ? null : sanitizePublicText(diag.file),
    entryKey: diag.entryKey === null ? null : sanitizePublicText(diag.entryKey),
    message: sanitizePublicText(diag.message)
  })).sort(compareDiagnosticsForOutput);
  return {
    toolVersion: sanitizePublicText(report.toolVersion),
    baseCommit: report.baseCommit === null ? null : sanitizePublicText(report.baseCommit),
    headCommit: report.headCommit === null ? null : sanitizePublicText(report.headCommit),
    status: report.status,
    decision: report.decision,
    failOn: report.failOn,
    summary: {
      blockingCount: report.summary.blockingCount,
      warningCount: report.summary.warningCount,
      diagnosticErrorCount: report.summary.diagnosticErrorCount,
      bySeverity: {
        critical: report.summary.bySeverity.critical,
        high: report.summary.bySeverity.high,
        medium: report.summary.bySeverity.medium,
        info: report.summary.bySeverity.info
      }
    },
    files,
    findings,
    diagnostics,
    suppressions: {
      allowHosts: report.suppressions.allowHosts.map(sanitizePublicText).sort(compareCodePoint),
      ignorePaths: report.suppressions.ignorePaths.map(sanitizePublicText).sort(compareCodePoint),
      ignoreRules: report.suppressions.ignoreRules.map(sanitizePublicText).sort(compareCodePoint),
      suppressedFindingCount: report.suppressions.suppressedFindingCount,
      ignoredFileCount: report.suppressions.ignoredFileCount
    },
    offlineScope: {
      npmV3: sanitizePublicText(report.offlineScope.npmV3),
      pnpmV9: sanitizePublicText(report.offlineScope.pnpmV9),
      provenanceAndCve: sanitizePublicText(report.offlineScope.provenanceAndCve)
    }
  };
}
__name(sanitizeAndSortReport, "sanitizeAndSortReport");

// src/reporters/annotations.ts
var MAX_ANNOTATIONS_PER_LEVEL = 10;
var MAX_ITEMS_BEFORE_OVERFLOW = 9;
function formatAnnotationLine(level, rawFile, rawTitle, rawBody) {
  const escapedTitle = escapeAnnotationProperty(rawTitle);
  const escapedBody = escapeAnnotationMessage(rawBody);
  if (rawFile !== null && rawFile.length > 0) {
    const escapedFile = escapeAnnotationProperty(rawFile);
    if (escapedFile.length > 0) {
      return `::${level} file=${escapedFile},title=${escapedTitle}::${escapedBody}`;
    }
  }
  return `::${level} title=${escapedTitle}::${escapedBody}`;
}
__name(formatAnnotationLine, "formatAnnotationLine");
function diagnosticToLine(level, diagnostic) {
  const body = diagnostic.entryKey !== null && escapeAnnotationMessage(diagnostic.entryKey).length > 0 ? `${diagnostic.message} (entry: ${diagnostic.entryKey})` : diagnostic.message;
  return formatAnnotationLine(
    level,
    diagnostic.file,
    `lockdiff-guard: ${diagnostic.code}`,
    body
  );
}
__name(diagnosticToLine, "diagnosticToLine");
function findingToLine(level, finding) {
  return formatAnnotationLine(
    level,
    finding.file,
    `lockdiff-guard: ${finding.ruleId} (${finding.severity})`,
    `${finding.subject}: ${finding.message} Action: ${finding.action}`
  );
}
__name(findingToLine, "findingToLine");
function emitLevel(out, level, lines) {
  const total = lines.length;
  if (total === 0) return;
  const hasOverflow = total > MAX_ANNOTATIONS_PER_LEVEL;
  const emitCount = hasOverflow ? MAX_ITEMS_BEFORE_OVERFLOW : total;
  for (let i = 0; i < emitCount; i += 1) {
    out.push(lines[i]);
  }
  if (hasOverflow) {
    const remaining = total - MAX_ITEMS_BEFORE_OVERFLOW;
    out.push(
      formatAnnotationLine(
        level,
        null,
        "lockdiff-guard: overflow",
        `...and ${remaining} more items \u2014 see Job Summary`
      )
    );
  }
}
__name(emitLevel, "emitLevel");
function sortByKey(items, toKey, toLine, compare) {
  const keyed = items.map((raw) => ({ key: toKey(raw), line: toLine(raw) }));
  keyed.sort((a, b) => compare(a.key, b.key) || compareCodePoint(a.line, b.line));
  return keyed.map((entry) => entry.line);
}
__name(sortByKey, "sortByKey");
function diagnosticSortKey(d) {
  return {
    level: d.level,
    code: sanitizePublicText(d.code),
    file: d.file === null ? null : sanitizePublicText(d.file),
    entryKey: d.entryKey === null ? null : sanitizePublicText(d.entryKey),
    message: sanitizePublicText(d.message)
  };
}
__name(diagnosticSortKey, "diagnosticSortKey");
function findingSortKey(f) {
  return {
    ruleId: sanitizePublicText(f.ruleId),
    severity: f.severity,
    file: sanitizePublicText(f.file),
    subject: sanitizePublicText(f.subject),
    entryKey: sanitizePublicText(f.entryKey),
    before: f.before === null ? null : sanitizePublicText(f.before),
    after: f.after === null ? null : sanitizePublicText(f.after),
    message: sanitizePublicText(f.message),
    action: sanitizePublicText(f.action)
  };
}
__name(findingSortKey, "findingSortKey");
function buildAnnotationLines(report) {
  const errorDiagnosticLines = sortByKey(
    report.diagnostics.filter((d) => d.level === "error"),
    diagnosticSortKey,
    (d) => diagnosticToLine("error", d),
    compareDiagnosticsForOutput
  );
  const blockingFindingLines = sortByKey(
    report.findings.filter((f) => isBlockingSeverity2(f.severity, report.failOn)),
    findingSortKey,
    (f) => findingToLine("error", f),
    compareFindingsForOutput
  );
  const warningFindingLines = sortByKey(
    report.findings.filter(
      (f) => !isBlockingSeverity2(f.severity, report.failOn) && f.severity !== "info"
    ),
    findingSortKey,
    (f) => findingToLine("warning", f),
    compareFindingsForOutput
  );
  const errorLines = [...errorDiagnosticLines, ...blockingFindingLines];
  const lines = [];
  emitLevel(lines, "error", errorLines);
  emitLevel(lines, "warning", warningFindingLines);
  return lines;
}
__name(buildAnnotationLines, "buildAnnotationLines");
function formatAnnotations(report) {
  const lines = buildAnnotationLines(report);
  return lines.length === 0 ? "" : `${lines.join("\n")}
`;
}
__name(formatAnnotations, "formatAnnotations");

// src/reporters/markdown.ts
var MAX_MARKDOWN_BYTES = 512 * 1024;
var FULL_SHA_RE = /^[0-9a-fA-F]{40}$/;
function byteLength(text) {
  return Buffer.byteLength(text, "utf8");
}
__name(byteLength, "byteLength");
function formatDecisionHeadline(decision) {
  if (decision === "pass") return "## lockdiff-guard: PASSED";
  if (decision === "block") return "## lockdiff-guard: BLOCKED";
  return "## lockdiff-guard: INCOMPLETE";
}
__name(formatDecisionHeadline, "formatDecisionHeadline");
function formatHonestSummaryLine(report) {
  const { blockingCount, warningCount, diagnosticErrorCount, bySeverity } = report.summary;
  const infoCount = bySeverity.info;
  if (report.decision === "error") {
    if (blockingCount > 0) {
      return `INCOMPLETE - ${diagnosticErrorCount} error diagnostic(s); ${blockingCount} blocking finding(s) also detected.`;
    }
    return `INCOMPLETE - ${diagnosticErrorCount} error diagnostic(s); scan incomplete.`;
  }
  if (report.decision === "block") {
    return `${blockingCount} blocking finding(s); ${warningCount} warning(s), ${infoCount} info.`;
  }
  if (report.findings.length === 0) {
    return "No risky structural or policy changes found.";
  }
  return `No blocking changes found; ${warningCount} warning(s), ${infoCount} info.`;
}
__name(formatHonestSummaryLine, "formatHonestSummaryLine");
function formatCommit(commit) {
  if (commit === null) return "unavailable";
  if (FULL_SHA_RE.test(commit)) return commit.slice(0, 12);
  return escapeMarkdownLiteral(commit);
}
__name(formatCommit, "formatCommit");
function formatDiagnosticRow(diag) {
  const level = escapeMarkdownLiteral(diag.level);
  const code = escapeMarkdownLiteral(diag.code);
  const file = diag.file === null ? "n/a" : escapeMarkdownLiteral(diag.file);
  const entry = diag.entryKey === null ? "n/a" : escapeMarkdownLiteral(diag.entryKey);
  const message = escapeMarkdownLiteral(diag.message);
  return `| ${level} | ${code} | ${file} | ${entry} | ${message} |
`;
}
__name(formatDiagnosticRow, "formatDiagnosticRow");
function formatFindingChange(before, after) {
  if (before === null && after === null) return "-";
  const left = before === null ? "(none)" : escapeMarkdownLiteral(before);
  const right = after === null ? "(none)" : escapeMarkdownLiteral(after);
  return `${left} -> ${right}`;
}
__name(formatFindingChange, "formatFindingChange");
function formatFindingRow(finding) {
  const severity = escapeMarkdownLiteral(finding.severity);
  const rule = escapeMarkdownLiteral(finding.ruleId);
  const file = escapeMarkdownLiteral(finding.file);
  const subject = escapeMarkdownLiteral(finding.subject);
  const change = formatFindingChange(finding.before, finding.after);
  const message = escapeMarkdownLiteral(finding.message);
  const action = escapeMarkdownLiteral(finding.action);
  return `| ${severity} | ${rule} | ${file} | ${subject} | ${change} | ${message} | ${action} |
`;
}
__name(formatFindingRow, "formatFindingRow");
function formatFileRow(file) {
  const filePath = escapeMarkdownLiteral(file.path);
  const role = escapeMarkdownLiteral(file.role);
  const format = escapeMarkdownLiteral(file.format);
  const change = escapeMarkdownLiteral(file.changeKind);
  return `| ${filePath} | ${role} | ${format} | ${change} |
`;
}
__name(formatFileRow, "formatFileRow");
function formatTruncationFooter(maxBytes, omittedDiagnostics, omittedFindings, omittedFiles) {
  const parts = [];
  if (omittedDiagnostics > 0) {
    parts.push(`${omittedDiagnostics} diagnostic(s)`);
  }
  if (omittedFindings > 0) {
    parts.push(`${omittedFindings} finding(s)`);
  }
  if (omittedFiles > 0) {
    parts.push(`${omittedFiles} file(s)`);
  }
  return `
> Truncated to stay under ${maxBytes} bytes: ${parts.join(", ")} omitted. Summary counts and exit decision are unchanged.
`;
}
__name(formatTruncationFooter, "formatTruncationFooter");
function tokenizeEscapedMarkdown(text) {
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("&amp;", i)) {
      tokens.push("&amp;");
      i += 5;
      continue;
    }
    if (text.startsWith("&lt;", i) || text.startsWith("&gt;", i)) {
      tokens.push(text.slice(i, i + 4));
      i += 4;
      continue;
    }
    const ch = text.charCodeAt(i);
    if (ch === 92 && i + 1 < text.length) {
      const cp2 = text.codePointAt(i + 1);
      const step2 = cp2 > 65535 ? 2 : 1;
      tokens.push(text.slice(i, i + 1 + step2));
      i += 1 + step2;
      continue;
    }
    const cp = text.codePointAt(i);
    const step = cp > 65535 ? 2 : 1;
    tokens.push(text.slice(i, i + step));
    i += step;
  }
  return tokens;
}
__name(tokenizeEscapedMarkdown, "tokenizeEscapedMarkdown");
function sliceToUtf8Bytes(text, maxContentBytes) {
  if (maxContentBytes <= 0 || text.length === 0) return "";
  if (byteLength(text) <= maxContentBytes) return text;
  const tokens = tokenizeEscapedMarkdown(text);
  let out = "";
  let used = 0;
  for (const token of tokens) {
    const size = byteLength(token);
    if (used + size > maxContentBytes) break;
    out += token;
    used += size;
  }
  return out;
}
__name(sliceToUtf8Bytes, "sliceToUtf8Bytes");
function buildCompactFallback(headline, summaryLine, maxAllowedBytes, maxBytes, totalDiagnostics, totalFindings, totalFiles) {
  if (maxAllowedBytes <= 0) return "";
  if (maxAllowedBytes === 1) return "\n";
  const candidates = [];
  if (totalDiagnostics + totalFindings + totalFiles > 0) {
    const parts = [];
    if (totalDiagnostics > 0) parts.push(`${totalDiagnostics} diagnostic(s)`);
    if (totalFindings > 0) parts.push(`${totalFindings} finding(s)`);
    if (totalFiles > 0) parts.push(`${totalFiles} file(s)`);
    const shortNotice = `> Truncated: ${parts.join(", ")} omitted.
`;
    const fullFooter = formatTruncationFooter(
      maxBytes,
      totalDiagnostics,
      totalFindings,
      totalFiles
    );
    candidates.push(
      `${headline}

${summaryLine}
${fullFooter}`,
      `${headline}
${summaryLine}
${shortNotice}`,
      `${headline}
${shortNotice}`
    );
  }
  candidates.push(`${headline}
${summaryLine}
`, `${headline}
`);
  for (const candidate of candidates) {
    if (byteLength(candidate) <= maxAllowedBytes) {
      return candidate;
    }
  }
  return `${sliceToUtf8Bytes(headline, maxAllowedBytes - 1)}
`;
}
__name(buildCompactFallback, "buildCompactFallback");
function formatBoundedSuppressionList(label, items, budgetBytes) {
  const prefix = `- ${label}: `;
  if (items.length === 0) {
    return `${prefix}none`;
  }
  const escaped = items.map(escapeMarkdownLiteral);
  const fullLine = `${prefix}${escaped.join(", ")}`;
  if (byteLength(fullLine) <= budgetBytes) {
    return fullLine;
  }
  const worstSuffixBytes = byteLength(`, ${escaped.length} omitted`);
  let used = byteLength(prefix);
  let shown = 0;
  for (const item of escaped) {
    const sepBytes = shown === 0 ? 0 : 2;
    const addedBytes = sepBytes + byteLength(item);
    if (used + addedBytes + worstSuffixBytes > budgetBytes) {
      break;
    }
    used += addedBytes;
    shown += 1;
  }
  const omitted = escaped.length - shown;
  if (shown === 0) {
    return `${prefix}${omitted} omitted`;
  }
  return `${prefix}${escaped.slice(0, shown).join(", ")}, ${omitted} omitted`;
}
__name(formatBoundedSuppressionList, "formatBoundedSuppressionList");
function computeRemainingTableBytes(tables, tableIndex, rowIndex, includeCurrentHeader) {
  let total = 0;
  for (let t = tableIndex; t < tables.length; t += 1) {
    const table = tables[t];
    const startRow = t === tableIndex ? rowIndex : 0;
    if (t > tableIndex || includeCurrentHeader) {
      total += byteLength(table.header);
    }
    for (let r = startRow; r < table.rows.length; r += 1) {
      total += byteLength(table.rows[r]);
    }
  }
  return total;
}
__name(computeRemainingTableBytes, "computeRemainingTableBytes");
function formatMarkdownReport(report, options) {
  const rawMaxBytes = options?.maxBytes ?? MAX_MARKDOWN_BYTES;
  if (!Number.isSafeInteger(rawMaxBytes) || rawMaxBytes <= 0) {
    throw new RangeError("maxBytes must be a positive safe integer");
  }
  const maxBytes = Math.min(rawMaxBytes, MAX_MARKDOWN_BYTES);
  const maxAllowedBytes = maxBytes - 1;
  const sanitized = sanitizeAndSortReport(report);
  const { summary, suppressions, offlineScope } = sanitized;
  const exitCode = exitCodeForReport(sanitized);
  const headline = formatDecisionHeadline(sanitized.decision);
  const summaryLine = formatHonestSummaryLine(sanitized);
  const baseCommit = formatCommit(sanitized.baseCommit);
  const headCommit = formatCommit(sanitized.headCommit);
  const fixedBeforeLists = [
    headline,
    "",
    summaryLine,
    "",
    `- Status: ${escapeMarkdownLiteral(sanitized.status)}, Decision: ${escapeMarkdownLiteral(sanitized.decision)}, Fail-on: ${escapeMarkdownLiteral(sanitized.failOn)}, Exit code: ${exitCode}`,
    `- Commits: ${baseCommit} -> ${headCommit}`,
    `- Blocking: ${summary.blockingCount}, Warnings: ${summary.warningCount}, Info: ${summary.bySeverity.info}, Diagnostic errors: ${summary.diagnosticErrorCount}, Files: ${sanitized.files.length}`,
    "",
    "### Offline Scope",
    "",
    `- npm v3: ${escapeMarkdownLiteral(offlineScope.npmV3)}`,
    `- pnpm v9: ${escapeMarkdownLiteral(offlineScope.pnpmV9)}`,
    `- Provenance and CVE: ${escapeMarkdownLiteral(offlineScope.provenanceAndCve)}`,
    "",
    "### Suppressions",
    "",
    `- Suppressed findings: ${suppressions.suppressedFindingCount}`,
    `- Ignored files: ${suppressions.ignoredFileCount}`,
    ""
  ].join("\n");
  const totalDiagnostics = sanitized.diagnostics.length;
  const totalFindings = sanitized.findings.length;
  const totalFiles = sanitized.files.length;
  const worstCaseFooterBytes = totalDiagnostics + totalFindings + totalFiles === 0 ? 0 : byteLength(
    formatTruncationFooter(maxBytes, totalDiagnostics, totalFindings, totalFiles)
  );
  const listSpecs = [
    { label: "Allow hosts", items: suppressions.allowHosts },
    { label: "Ignore rules", items: suppressions.ignoreRules },
    { label: "Ignore paths", items: suppressions.ignorePaths }
  ];
  const minLines = listSpecs.map(
    (spec) => spec.items.length === 0 ? `- ${spec.label}: none` : `- ${spec.label}: ${spec.items.length} omitted`
  );
  const fixedHeaderBytes = byteLength(fixedBeforeLists) + byteLength(minLines.join("\n")) + 1;
  if (fixedHeaderBytes + worstCaseFooterBytes > maxAllowedBytes) {
    return buildCompactFallback(
      headline,
      summaryLine,
      maxAllowedBytes,
      maxBytes,
      totalDiagnostics,
      totalFindings,
      totalFiles
    );
  }
  let listBudget = maxAllowedBytes - worstCaseFooterBytes - byteLength(fixedBeforeLists) - 1;
  const renderedLists = [];
  for (let i = 0; i < listSpecs.length; i += 1) {
    const spec = listSpecs[i];
    const newlineBytes = i === 0 ? 0 : 1;
    let reserveAfter = 0;
    for (let j = i + 1; j < listSpecs.length; j += 1) {
      reserveAfter += byteLength(minLines[j]) + 1;
    }
    const thisBudget = listBudget - newlineBytes - reserveAfter;
    const line = formatBoundedSuppressionList(spec.label, spec.items, thisBudget);
    renderedLists.push(line);
    listBudget -= newlineBytes + byteLength(line);
  }
  let output = `${fixedBeforeLists}${renderedLists.join("\n")}
`;
  let usedBytes = byteLength(output);
  const tables = [];
  if (totalDiagnostics > 0) {
    tables.push({
      kind: "diagnostics",
      header: "\n### Diagnostics\n\n| Level | Code | File | Entry | Message |\n| --- | --- | --- | --- | --- |\n",
      rows: sanitized.diagnostics.map(formatDiagnosticRow)
    });
  }
  if (totalFindings > 0) {
    tables.push({
      kind: "findings",
      header: "\n### Findings\n\n| Severity | Rule | File | Subject | Change | Message | Action |\n| --- | --- | --- | --- | --- | --- | --- |\n",
      rows: sanitized.findings.map(formatFindingRow)
    });
  }
  if (totalFiles > 0) {
    tables.push({
      kind: "files",
      header: "\n### Scanned Files\n\n| Path | Role | Format | Change |\n| --- | --- | --- | --- |\n",
      rows: sanitized.files.map(formatFileRow)
    });
  }
  let omittedDiagnostics = 0;
  let omittedFindings = 0;
  let omittedFiles = 0;
  const recordOmitted = /* @__PURE__ */ __name((kind, count) => {
    if (count <= 0) return;
    if (kind === "diagnostics") omittedDiagnostics += count;
    else if (kind === "findings") omittedFindings += count;
    else omittedFiles += count;
  }, "recordOmitted");
  let truncated = false;
  let emitAllRemaining = false;
  for (let t = 0; t < tables.length; t += 1) {
    const table = tables[t];
    if (truncated) {
      recordOmitted(table.kind, table.rows.length);
      continue;
    }
    const headerBytes = byteLength(table.header);
    const firstRowBytes = byteLength(table.rows[0]);
    if (!emitAllRemaining) {
      if (usedBytes + headerBytes + firstRowBytes + worstCaseFooterBytes > maxAllowedBytes) {
        const remainingBytes = computeRemainingTableBytes(tables, t, 0, true);
        if (usedBytes + remainingBytes <= maxAllowedBytes) {
          emitAllRemaining = true;
        } else {
          truncated = true;
          recordOmitted(table.kind, table.rows.length);
          continue;
        }
      }
    }
    output += table.header;
    usedBytes += headerBytes;
    for (let r = 0; r < table.rows.length; r += 1) {
      const row = table.rows[r];
      const rowBytes = byteLength(row);
      if (!emitAllRemaining) {
        if (usedBytes + rowBytes + worstCaseFooterBytes > maxAllowedBytes) {
          const remainingBytes = computeRemainingTableBytes(tables, t, r, false);
          if (usedBytes + remainingBytes <= maxAllowedBytes) {
            emitAllRemaining = true;
          } else {
            truncated = true;
            recordOmitted(table.kind, table.rows.length - r);
            break;
          }
        }
      }
      output += row;
      usedBytes += rowBytes;
    }
  }
  if (truncated) {
    const footer = formatTruncationFooter(
      maxBytes,
      omittedDiagnostics,
      omittedFindings,
      omittedFiles
    );
    output += footer;
  }
  return output;
}
__name(formatMarkdownReport, "formatMarkdownReport");

// src/action.ts
var ACTION_OUTPUT_NAMES = Object.freeze([
  "status",
  "decision",
  "blocking-count",
  "warning-count",
  "diagnostic-count"
]);
var VALID_FAIL_ON_LEVELS2 = /* @__PURE__ */ new Set([
  "critical",
  "high",
  "medium",
  "none"
]);
var VALID_STATUSES = /* @__PURE__ */ new Set(["complete", "incomplete"]);
var VALID_DECISIONS = /* @__PURE__ */ new Set(["pass", "block", "error"]);
var NON_NEGATIVE_INT_RE2 = /^(?:0|[1-9][0-9]*)$/;
var INPUT_CONTROL_CHAR_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
var STRICT_CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
var WINDOWS_DRIVE_PREFIX_RE2 = /^[A-Za-z]:/;
var LIST_SEP_RE = /[\r\n,]+/;
var ASCII_EDGE_WS_RE = /^[ \t]+|[ \t]+$/g;
var READ_CHUNK_BYTES = 64 * 1024;
var O_NOFOLLOW_FLAG = fsConstants2.O_NOFOLLOW ?? 0;
var FATAL_UTF8_DECODER3 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
var EVENT_PARSE_OPTIONS = Object.freeze({
  maxFileBytes: MAX_FILE_BYTES,
  maxDepth: MAX_DEPTH,
  maxEntries: MAX_ENTRIES,
  maxScalarBytes: MAX_SCALAR_BYTES
});
var EMPTY_SUPPRESSIONS = Object.freeze({
  allowHosts: Object.freeze([]),
  ignorePaths: Object.freeze([]),
  ignoreRules: Object.freeze([]),
  suppressedFindingCount: 0,
  ignoredFileCount: 0
});
function makeErrorDiagnostic3(code, message) {
  return Object.freeze({
    level: "error",
    code,
    file: null,
    entryKey: null,
    message
  });
}
__name(makeErrorDiagnostic3, "makeErrorDiagnostic");
function compareNullablePresence4(a, b) {
  if (a === null) return b === null ? 0 : -1;
  return b === null ? 1 : 0;
}
__name(compareNullablePresence4, "compareNullablePresence");
function compareDiagnostics5(a, b) {
  return DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] || compareCodePoint(a.code, b.code) || compareCodePoint(a.file ?? "", b.file ?? "") || compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") || compareCodePoint(a.message, b.message) || compareNullablePresence4(a.file, b.file) || compareNullablePresence4(a.entryKey, b.entryKey);
}
__name(compareDiagnostics5, "compareDiagnostics");
function dedupAndSortDiagnostics2(input) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 0; i < input.length; i += 1) {
    const d = input[i];
    const key = JSON.stringify([d.level, d.code, d.file, d.entryKey, d.message]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      Object.freeze({
        level: d.level,
        code: d.code,
        file: d.file,
        entryKey: d.entryKey,
        message: d.message
      })
    );
  }
  out.sort(compareDiagnostics5);
  return Object.freeze(out);
}
__name(dedupAndSortDiagnostics2, "dedupAndSortDiagnostics");
function countErrorDiagnostics(diagnostics) {
  let count = 0;
  for (let i = 0; i < diagnostics.length; i += 1) {
    if (diagnostics[i].level === "error") {
      count += 1;
    }
  }
  return count;
}
__name(countErrorDiagnostics, "countErrorDiagnostics");
function buildIncompleteReport(params) {
  const diagnostics = dedupAndSortDiagnostics2(params.diagnostics);
  return Object.freeze({
    toolVersion: DEFAULT_TOOL_VERSION,
    baseCommit: params.baseCommit ?? null,
    headCommit: params.headCommit ?? null,
    status: "incomplete",
    decision: "error",
    failOn: params.failOn ?? "high",
    summary: Object.freeze({
      blockingCount: 0,
      warningCount: 0,
      diagnosticErrorCount: countErrorDiagnostics(diagnostics),
      bySeverity: Object.freeze({
        critical: 0,
        high: 0,
        medium: 0,
        info: 0
      })
    }),
    files: Object.freeze([]),
    findings: Object.freeze([]),
    diagnostics,
    suppressions: params.suppressions ?? EMPTY_SUPPRESSIONS,
    offlineScope: DEFAULT_OFFLINE_SCOPE
  });
}
__name(buildIncompleteReport, "buildIncompleteReport");
function withErrorDiagnostic(report, diagnostic) {
  const diagnostics = dedupAndSortDiagnostics2([...report.diagnostics, diagnostic]);
  return Object.freeze({
    ...report,
    status: "incomplete",
    decision: "error",
    summary: Object.freeze({
      ...report.summary,
      diagnosticErrorCount: countErrorDiagnostics(diagnostics)
    }),
    diagnostics
  });
}
__name(withErrorDiagnostic, "withErrorDiagnostic");
function parseActionListInput(raw) {
  if (raw === void 0) {
    return { ok: true, values: Object.freeze([]) };
  }
  if (typeof raw !== "string") {
    return { ok: false };
  }
  if (!checkScalarBytes(raw, MAX_SCALAR_BYTES).ok) {
    return { ok: false };
  }
  if (INPUT_CONTROL_CHAR_RE.test(raw)) {
    return { ok: false };
  }
  const parts = raw.split(LIST_SEP_RE);
  const values = [];
  for (let i = 0; i < parts.length; i += 1) {
    const trimmed = parts[i].replace(ASCII_EDGE_WS_RE, "");
    if (trimmed.length > 0) {
      values.push(trimmed);
    }
  }
  return { ok: true, values: Object.freeze(values) };
}
__name(parseActionListInput, "parseActionListInput");
function isValidIgnorePathGlob2(glob) {
  if (glob.length === 0) return false;
  if (STRICT_CONTROL_CHAR_RE.test(glob)) return false;
  if (!checkScalarBytes(glob, MAX_SCALAR_BYTES).ok) return false;
  if (glob.includes("\\")) return false;
  if (glob.startsWith("/")) return false;
  if (WINDOWS_DRIVE_PREFIX_RE2.test(glob)) return false;
  const segments = glob.split("/");
  let hasMeaningfulSegment = false;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg === "..") return false;
    if (seg !== "" && seg !== ".") {
      hasMeaningfulSegment = true;
    }
  }
  return hasMeaningfulSegment;
}
__name(isValidIgnorePathGlob2, "isValidIgnorePathGlob");
function validateActionInputs(env) {
  const diagnostics = [];
  let failOn = "high";
  const rawFailOn = env["INPUT_FAIL-ON"];
  if (rawFailOn !== void 0) {
    if (typeof rawFailOn !== "string" || !checkScalarBytes(rawFailOn, MAX_SCALAR_BYTES).ok || INPUT_CONTROL_CHAR_RE.test(rawFailOn)) {
      diagnostics.push(
        makeErrorDiagnostic3("CONFIG_INVALID_FAIL_ON", "Invalid fail-on threshold value")
      );
    } else {
      const trimmed = rawFailOn.replace(ASCII_EDGE_WS_RE, "");
      if (trimmed.length === 0) {
        failOn = "high";
      } else if (VALID_FAIL_ON_LEVELS2.has(trimmed)) {
        failOn = trimmed;
      } else {
        diagnostics.push(
          makeErrorDiagnostic3("CONFIG_INVALID_FAIL_ON", "Invalid fail-on threshold value")
        );
      }
    }
  }
  const allowHostsSet = /* @__PURE__ */ new Set();
  const allowHostsParsed = parseActionListInput(env["INPUT_ALLOW-HOSTS"]);
  if (!allowHostsParsed.ok) {
    diagnostics.push(
      makeErrorDiagnostic3("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value")
    );
  } else {
    for (let i = 0; i < allowHostsParsed.values.length; i += 1) {
      const canonical = canonicalizeAllowHost(allowHostsParsed.values[i]);
      if (!canonical.ok) {
        diagnostics.push(
          makeErrorDiagnostic3("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value")
        );
        continue;
      }
      allowHostsSet.add(canonical.hostPort);
    }
  }
  const ignorePathsSet = /* @__PURE__ */ new Set();
  const ignorePathsParsed = parseActionListInput(env["INPUT_IGNORE-PATHS"]);
  if (!ignorePathsParsed.ok) {
    diagnostics.push(
      makeErrorDiagnostic3("CONFIG_INVALID_IGNORE_PATH", "Invalid ignore-path glob pattern")
    );
  } else {
    for (let i = 0; i < ignorePathsParsed.values.length; i += 1) {
      const glob = ignorePathsParsed.values[i];
      if (!isValidIgnorePathGlob2(glob)) {
        diagnostics.push(
          makeErrorDiagnostic3("CONFIG_INVALID_IGNORE_PATH", "Invalid ignore-path glob pattern")
        );
        continue;
      }
      ignorePathsSet.add(glob);
    }
  }
  const ignoreRulesSet = /* @__PURE__ */ new Set();
  const ignoreRulesParsed = parseActionListInput(env["INPUT_IGNORE-RULES"]);
  if (!ignoreRulesParsed.ok) {
    diagnostics.push(
      makeErrorDiagnostic3("CONFIG_INVALID_IGNORE_RULE", "Invalid ignore-rule ID")
    );
  } else {
    for (let i = 0; i < ignoreRulesParsed.values.length; i += 1) {
      const ruleId = ignoreRulesParsed.values[i];
      if (!VALID_RULE_IDS.has(ruleId)) {
        diagnostics.push(
          makeErrorDiagnostic3("CONFIG_INVALID_IGNORE_RULE", "Invalid ignore-rule ID")
        );
        continue;
      }
      ignoreRulesSet.add(ruleId);
    }
  }
  const allowHosts = Object.freeze([...allowHostsSet].sort(compareCodePoint));
  const ignorePaths = Object.freeze([...ignorePathsSet].sort(compareCodePoint));
  const ignoreRules = Object.freeze([...ignoreRulesSet].sort(compareCodePoint));
  return {
    failOn,
    allowHosts,
    ignorePaths,
    ignoreRules,
    suppressions: Object.freeze({
      allowHosts,
      ignorePaths,
      ignoreRules,
      suppressedFindingCount: 0,
      ignoredFileCount: 0
    }),
    diagnostics
  };
}
__name(validateActionInputs, "validateActionInputs");
function sameFileIdentity(a, b) {
  if (a.ino === 0 || b.ino === 0) return true;
  return a.dev === b.dev && a.ino === b.ino;
}
__name(sameFileIdentity, "sameFileIdentity");
function readEventFileHardened(eventPath) {
  if (eventPath.length === 0 || eventPath.includes("\0")) {
    return null;
  }
  let fd = null;
  try {
    const lst = lstatSync2(eventPath);
    if (lst.isSymbolicLink() || !lst.isFile()) {
      return null;
    }
    fd = openSync(eventPath, fsConstants2.O_RDONLY | O_NOFOLLOW_FLAG);
    const fst = fstatSync(fd);
    if (!fst.isFile() || !sameFileIdentity(lst, fst) || fst.size > MAX_FILE_BYTES) {
      return null;
    }
    const chunk = Buffer.allocUnsafe(READ_CHUNK_BYTES);
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const bytesRead = readSync(fd, chunk, 0, chunk.byteLength, null);
      if (bytesRead === 0) break;
      totalBytes += bytesRead;
      if (totalBytes > MAX_FILE_BYTES) {
        return null;
      }
      chunks.push(Buffer.from(chunk.subarray(0, bytesRead)));
    }
    const buffer = chunks.length === 0 ? Buffer.alloc(0) : Buffer.concat(chunks, totalBytes);
    if (buffer.includes(0)) {
      return null;
    }
    return FATAL_UTF8_DECODER3.decode(buffer);
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
      }
    }
  }
}
__name(readEventFileHardened, "readEventFileHardened");
function validatePullRequestEvent(env) {
  const invalid = /* @__PURE__ */ __name(() => ({
    ok: false,
    diagnostic: makeErrorDiagnostic3(
      "ACTION_INVALID_EVENT",
      "Invalid or missing pull_request event metadata"
    )
  }), "invalid");
  if (env["GITHUB_EVENT_NAME"] !== "pull_request") {
    return invalid();
  }
  const eventPath = env["GITHUB_EVENT_PATH"];
  if (typeof eventPath !== "string" || eventPath.length === 0 || eventPath.includes("\0")) {
    return invalid();
  }
  const eventText = readEventFileHardened(eventPath);
  if (eventText === null) {
    return invalid();
  }
  const parsed = parseSafeJson(eventText, "github-event.json", EVENT_PARSE_OPTIONS);
  if (!parsed.ok || !isSafeObject(parsed.value)) {
    return invalid();
  }
  const pullRequest = parsed.value["pull_request"];
  if (!isSafeObject(pullRequest)) {
    return invalid();
  }
  const base = pullRequest["base"];
  const head = pullRequest["head"];
  if (!isSafeObject(base) || !isSafeObject(head)) {
    return invalid();
  }
  const baseSha = base["sha"];
  const headSha = head["sha"];
  if (typeof baseSha !== "string" || typeof headSha !== "string") {
    return invalid();
  }
  if (!isActionHexSha40(baseSha) || !isActionHexSha40(headSha)) {
    return invalid();
  }
  return { ok: true, baseSha, headSha };
}
__name(validatePullRequestEvent, "validatePullRequestEvent");
function openAppendFileHardened(filePath) {
  if (filePath.length === 0 || filePath.includes("\0")) {
    return null;
  }
  let fd = null;
  try {
    let lst = null;
    try {
      lst = lstatSync2(filePath);
    } catch (err) {
      const code = err?.code;
      if (code !== "ENOENT") {
        return null;
      }
    }
    if (lst !== null && (lst.isSymbolicLink() || !lst.isFile())) {
      return null;
    }
    fd = openSync(
      filePath,
      fsConstants2.O_WRONLY | fsConstants2.O_APPEND | fsConstants2.O_CREAT | O_NOFOLLOW_FLAG,
      384
    );
    const fst = fstatSync(fd);
    if (!fst.isFile() || lst !== null && !sameFileIdentity(lst, fst)) {
      try {
        closeSync(fd);
      } catch {
      }
      return null;
    }
    return fd;
  } catch {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
      }
    }
    return null;
  }
}
__name(openAppendFileHardened, "openAppendFileHardened");
function writeAndCloseHardened(fd, content) {
  let wroteAll = false;
  let closeOk = true;
  try {
    const buf = Buffer.from(content, "utf8");
    let offset = 0;
    while (offset < buf.byteLength) {
      const written = writeSync(fd, buf, offset, buf.byteLength - offset);
      if (written <= 0) {
        return false;
      }
      offset += written;
    }
    wroteAll = true;
  } catch {
    return false;
  } finally {
    try {
      closeSync(fd);
    } catch {
      closeOk = false;
    }
  }
  return wroteAll && closeOk;
}
__name(writeAndCloseHardened, "writeAndCloseHardened");
function appendFileHardened(filePath, content) {
  const fd = openAppendFileHardened(filePath);
  if (fd === null) {
    return false;
  }
  return writeAndCloseHardened(fd, content);
}
__name(appendFileHardened, "appendFileHardened");
function isValidOutputValue(name, value) {
  if (typeof value !== "string") return false;
  switch (name) {
    case "status":
      return VALID_STATUSES.has(value);
    case "decision":
      return VALID_DECISIONS.has(value);
    case "blocking-count":
    case "warning-count":
    case "diagnostic-count":
      return NON_NEGATIVE_INT_RE2.test(value);
  }
}
__name(isValidOutputValue, "isValidOutputValue");
function delimiterCollides(delimiter, outputs) {
  for (let i = 0; i < ACTION_OUTPUT_NAMES.length; i += 1) {
    if (outputs[ACTION_OUTPUT_NAMES[i]].includes(delimiter)) {
      return true;
    }
  }
  return false;
}
__name(delimiterCollides, "delimiterCollides");
function formatGithubOutputBlock(outputs, delimiter) {
  for (let i = 0; i < ACTION_OUTPUT_NAMES.length; i += 1) {
    const name = ACTION_OUTPUT_NAMES[i];
    if (!isValidOutputValue(name, outputs[name])) {
      throw new RangeError(`Invalid GitHub Action output value for ${name}`);
    }
  }
  let chosenDelimiter;
  if (delimiter !== void 0) {
    if (typeof delimiter !== "string" || delimiter.length === 0 || delimiter.includes("\r") || delimiter.includes("\n") || delimiter.includes("\0") || delimiterCollides(delimiter, outputs)) {
      throw new RangeError("Invalid GitHub Action output delimiter");
    }
    chosenDelimiter = delimiter;
  } else {
    do {
      chosenDelimiter = `ghadelimiter_${randomBytes(16).toString("hex")}`;
    } while (delimiterCollides(chosenDelimiter, outputs));
  }
  let block = "";
  for (let i = 0; i < ACTION_OUTPUT_NAMES.length; i += 1) {
    const name = ACTION_OUTPUT_NAMES[i];
    block += `${name}<<${chosenDelimiter}
${outputs[name]}
${chosenDelimiter}
`;
  }
  return block;
}
__name(formatGithubOutputBlock, "formatGithubOutputBlock");
function formatStatusLine(report) {
  return `lockdiff-guard: ${report.decision} (status=${report.status}, blocking=${report.summary.blockingCount}, warnings=${report.summary.warningCount}, diagnostics=${report.summary.diagnosticErrorCount})
`;
}
__name(formatStatusLine, "formatStatusLine");
var OUTPUT_FAILURE_SUMMARY_ADDENDUM = "\n---\n\n> **Action Output Error (`ACTION_OUTPUT_WRITE_FAILED`):** Failed to write GitHub Action outputs. Final decision overridden to `error` (`incomplete`, exit code `2`).\n";
function emitSinks(initialReport, env, writeStdout) {
  let report = initialReport;
  const summaryPath = env["GITHUB_STEP_SUMMARY"];
  const outputPath = env["GITHUB_OUTPUT"];
  const hasSummaryPath = typeof summaryPath === "string" && summaryPath.length > 0;
  const hasOutputPath = typeof outputPath === "string" && outputPath.length > 0;
  let outputFd = null;
  let summaryWrittenBytes = 0;
  try {
    if (hasOutputPath) {
      outputFd = openAppendFileHardened(outputPath);
      if (outputFd === null) {
        report = withErrorDiagnostic(
          report,
          makeErrorDiagnostic3(
            "ACTION_OUTPUT_WRITE_FAILED",
            "Failed to write GitHub Action outputs"
          )
        );
      }
    }
    if (hasSummaryPath) {
      const markdown = formatMarkdownReport(report, { maxBytes: MAX_MARKDOWN_BYTES });
      const summaryBytes = Buffer.byteLength(markdown, "utf8");
      if (summaryBytes >= MAX_MARKDOWN_BYTES || !appendFileHardened(summaryPath, markdown)) {
        report = withErrorDiagnostic(
          report,
          makeErrorDiagnostic3(
            "ACTION_SUMMARY_WRITE_FAILED",
            "Failed to write GitHub step summary"
          )
        );
      } else {
        summaryWrittenBytes = summaryBytes;
      }
    }
    if (outputFd !== null) {
      const outputs = Object.freeze({
        status: report.status,
        decision: report.decision,
        "blocking-count": String(report.summary.blockingCount),
        "warning-count": String(report.summary.warningCount),
        "diagnostic-count": String(report.summary.diagnosticErrorCount)
      });
      const block = formatGithubOutputBlock(outputs);
      const fd = outputFd;
      outputFd = null;
      if (!writeAndCloseHardened(fd, block)) {
        report = withErrorDiagnostic(
          report,
          makeErrorDiagnostic3(
            "ACTION_OUTPUT_WRITE_FAILED",
            "Failed to write GitHub Action outputs"
          )
        );
        if (hasSummaryPath && summaryWrittenBytes > 0 && summaryWrittenBytes + Buffer.byteLength(OUTPUT_FAILURE_SUMMARY_ADDENDUM, "utf8") < MAX_MARKDOWN_BYTES) {
          appendFileHardened(summaryPath, OUTPUT_FAILURE_SUMMARY_ADDENDUM);
        }
      }
    }
  } finally {
    if (outputFd !== null) {
      try {
        closeSync(outputFd);
      } catch {
      }
    }
  }
  const annotations = formatAnnotations(report);
  if (annotations.length > 0) {
    writeStdout(annotations);
  }
  writeStdout(formatStatusLine(report));
  return exitCodeForDecision(report.decision);
}
__name(emitSinks, "emitSinks");
async function runAction(options) {
  const writeStdout = options?.stdout ?? ((chunk) => {
    process.stdout.write(chunk);
  });
  const env = options?.env ?? process.env;
  let failOn = "high";
  let suppressions = EMPTY_SUPPRESSIONS;
  let report;
  try {
    const eventRes = validatePullRequestEvent(env);
    if (!eventRes.ok) {
      report = buildIncompleteReport({ diagnostics: [eventRes.diagnostic] });
    } else {
      const inputs = validateActionInputs(env);
      failOn = inputs.failOn;
      suppressions = inputs.suppressions;
      if (inputs.diagnostics.length > 0) {
        report = buildIncompleteReport({
          diagnostics: inputs.diagnostics,
          failOn,
          suppressions
        });
      } else {
        const cwd = options?.cwd ?? process.cwd();
        const refRes = await resolveActionRefs({
          eventBaseSha: eventRes.baseSha,
          eventHeadSha: eventRes.headSha,
          cwd,
          parentEnv: env,
          ...options?.commandRunner !== void 0 ? { commandRunner: options.commandRunner } : {},
          ...options?.timeoutMs !== void 0 ? { timeoutMs: options.timeoutMs } : {}
        });
        if (!refRes.ok) {
          report = buildIncompleteReport({
            diagnostics: refRes.diagnostics,
            baseCommit: refRes.baseCommit,
            headCommit: refRes.headCommit,
            failOn,
            suppressions
          });
        } else {
          report = await scanGitCommits({
            baseCommit: refRes.baseCommit,
            headCommit: refRes.headCommit,
            cwd,
            failOn,
            allowHosts: inputs.allowHosts,
            ignorePaths: inputs.ignorePaths,
            ignoreRules: inputs.ignoreRules,
            toolVersion: DEFAULT_TOOL_VERSION,
            parentEnv: env,
            ...options?.commandRunner !== void 0 ? { commandRunner: options.commandRunner } : {},
            ...options?.timeoutMs !== void 0 ? { timeoutMs: options.timeoutMs } : {}
          });
        }
      }
    }
  } catch {
    report = buildIncompleteReport({
      diagnostics: [
        makeErrorDiagnostic3(
          "ACTION_INTERNAL_ERROR",
          "Unexpected internal error during Action execution"
        )
      ],
      failOn,
      suppressions
    });
  }
  try {
    return emitSinks(report, env, writeStdout);
  } catch {
    try {
      writeStdout(
        "::error title=lockdiff-guard%3A ACTION_INTERNAL_ERROR::Unexpected internal error during Action execution\n"
      );
      writeStdout(
        "lockdiff-guard: error (status=incomplete, blocking=0, warnings=0, diagnostics=1)\n"
      );
    } catch {
    }
    return 2;
  }
}
__name(runAction, "runAction");
function isMainEntrypoint(moduleUrl) {
  const invoked = process.argv[1];
  if (typeof invoked !== "string" || invoked.length === 0) {
    return false;
  }
  const modulePath = fileURLToPath(moduleUrl);
  const resolvedInvoked = path2.resolve(invoked);
  try {
    const realModule = realpathSync2(modulePath);
    const realInvoked = realpathSync2(resolvedInvoked);
    if (process.platform === "win32") {
      return realModule.toLowerCase() === realInvoked.toLowerCase();
    }
    return realModule === realInvoked;
  } catch {
    return pathToFileURL(resolvedInvoked).href === moduleUrl;
  }
}
__name(isMainEntrypoint, "isMainEntrypoint");
if (isMainEntrypoint(import.meta.url)) {
  void runAction().then((code) => {
    process.exitCode = code;
  });
}
export {
  formatGithubOutputBlock,
  parseActionListInput,
  runAction
};
