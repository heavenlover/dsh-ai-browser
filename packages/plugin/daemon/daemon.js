import { createRequire } from "node:module";
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
var __returnValue = (v) => v;
function __exportSetter(name, newValue) {
  this[name] = __returnValue.bind(null, newValue);
}
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, {
      get: all[name],
      enumerable: true,
      configurable: true,
      set: __exportSetter.bind(all, name)
    });
};
var __esm = (fn, res, err) => () => {
  if (fn)
    try {
      res = fn(fn = 0);
    } catch (e) {
      err = [e];
    }
  if (err)
    throw err[0];
  return res;
};
var __require = /* @__PURE__ */ createRequire(import.meta.url);

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/constants.js
var require_constants = __commonJS(function(exports, module) {
  var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
  var hasBlob = typeof Blob !== "undefined";
  if (hasBlob)
    BINARY_TYPES.push("blob");
  module.exports = {
    BINARY_TYPES,
    CLOSE_TIMEOUT: 30000,
    EMPTY_BUFFER: Buffer.alloc(0),
    GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
    hasBlob,
    kForOnEventAttribute: Symbol("kIsForOnEventAttribute"),
    kListener: Symbol("kListener"),
    kStatusCode: Symbol("status-code"),
    kWebSocket: Symbol("websocket"),
    NOOP: () => {}
  };
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS(function(exports, module) {
  var { websocketMask, websocketUnmask } = __require("http");
  var {
    types: { isAnyArrayBuffer }
  } = __require("util");
  var { EMPTY_BUFFER } = require_constants();
  var FastBuffer = Buffer[Symbol.species];
  function concat(list, totalLength) {
    if (list.length === 0)
      return EMPTY_BUFFER;
    if (list.length === 1)
      return list[0];
    const target = Buffer.allocUnsafe(totalLength);
    let offset = 0;
    for (let i = 0;i < list.length; i++) {
      const buf = list[i];
      target.set(buf, offset);
      offset += buf.length;
    }
    if (offset < totalLength) {
      return new FastBuffer(target.buffer, target.byteOffset, offset);
    }
    return target;
  }
  function concatSlow(list, totalLength) {
    if (list.length === 0)
      return EMPTY_BUFFER;
    if (list.length === 1) {
      const buf = list[0];
      if (buf.length === buf.buffer.byteLength)
        return buf;
      const target = Buffer.allocUnsafeSlow(buf.length);
      target.set(buf);
      return target;
    }
    const target = Buffer.allocUnsafeSlow(totalLength);
    let offset = 0;
    for (let i = 0;i < list.length; i++) {
      const buf = list[i];
      target.set(buf, offset);
      offset += buf.length;
    }
    if (offset < totalLength) {
      return new FastBuffer(target.buffer, target.byteOffset, offset);
    }
    return target;
  }
  function _mask(source, mask, output, offset, length) {
    for (let i = 0;i < length; i++) {
      output[offset + i] = source[i] ^ mask[i & 3];
    }
  }
  function _unmask(buffer, mask) {
    for (let i = 0;i < buffer.length; i++) {
      buffer[i] ^= mask[i & 3];
    }
  }
  function toArrayBuffer(buf) {
    if (buf.length === buf.buffer.byteLength) {
      return buf.buffer;
    }
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
  }
  function toBuffer(data) {
    toBuffer.readOnly = true;
    if (Buffer.isBuffer(data))
      return data;
    let buf;
    if (isAnyArrayBuffer(data)) {
      buf = new FastBuffer(data);
    } else if (ArrayBuffer.isView(data)) {
      buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
    } else {
      buf = Buffer.from(data);
      toBuffer.readOnly = false;
    }
    return buf;
  }
  module.exports = {
    concat,
    concatSlow,
    mask: _mask,
    toArrayBuffer,
    toBuffer,
    unmask: _unmask
  };
  if (websocketMask) {
    module.exports.mask = function(source, mask, output, offset, length) {
      if (length < 24)
        _mask(source, mask, output, offset, length);
      else
        websocketMask(source, mask, output, offset, length);
    };
    module.exports.unmask = function(buffer, mask) {
      if (buffer.length < 24)
        _unmask(buffer, mask);
      else
        websocketUnmask(buffer, mask);
    };
  } else if (!process.env.WS_NO_BUFFER_UTIL) {
    try {
      const bufferUtil = (()=>{throw new Error("Cannot require module "+"bufferutil");})();
      module.exports.mask = function(source, mask2, output, offset, length) {
        if (length < 48)
          _mask(source, mask2, output, offset, length);
        else
          bufferUtil.mask(source, mask2, output, offset, length);
      };
      module.exports.unmask = function(buffer, mask) {
        if (buffer.length < 32)
          _unmask(buffer, mask);
        else
          bufferUtil.unmask(buffer, mask);
      };
    } catch (e) {}
  }
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/limiter.js
var require_limiter = __commonJS(function(exports, module) {
  var kDone = Symbol("kDone");
  var kRun = Symbol("kRun");

  class Limiter {
    constructor(concurrency) {
      this[kDone] = () => {
        this.pending--;
        this[kRun]();
      };
      this.concurrency = concurrency || Infinity;
      this.jobs = [];
      this.pending = 0;
    }
    add(job) {
      this.jobs.push(job);
      this[kRun]();
    }
    [kRun]() {
      if (this.pending === this.concurrency)
        return;
      if (this.jobs.length) {
        const job = this.jobs.shift();
        this.pending++;
        job(this[kDone]);
      }
    }
  }
  module.exports = Limiter;
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS(function(exports, module) {
  var zlib = __require("zlib");
  var bufferUtil = require_buffer_util();
  var Limiter = require_limiter();
  var { kStatusCode } = require_constants();
  var FastBuffer = Buffer[Symbol.species];
  var TRAILER = Buffer.from([0, 0, 255, 255]);
  var kPerMessageDeflate = Symbol("permessage-deflate");
  var kTotalLength = Symbol("total-length");
  var kCallback = Symbol("callback");
  var kBuffers = Symbol("buffers");
  var kError = Symbol("error");
  var windowBitsRegex = /^(?:[89]|1[0-5])$/;
  var zlibLimiter;

  class PerMessageDeflate {
    constructor(options) {
      this._options = options || {};
      this._threshold = this._options.threshold !== undefined ? this._options.threshold : 1024;
      this._maxPayload = this._options.maxPayload | 0;
      this._isServer = !!this._options.isServer;
      this._deflate = null;
      this._inflate = null;
      this.params = null;
      if (!zlibLimiter) {
        const concurrency = this._options.concurrencyLimit !== undefined ? this._options.concurrencyLimit : 10;
        zlibLimiter = new Limiter(concurrency);
      }
    }
    static get extensionName() {
      return "permessage-deflate";
    }
    offer() {
      const params = {};
      if (this._options.serverNoContextTakeover) {
        params.server_no_context_takeover = true;
      }
      if (this._options.clientNoContextTakeover) {
        params.client_no_context_takeover = true;
      }
      if (this._options.serverMaxWindowBits) {
        params.server_max_window_bits = this._options.serverMaxWindowBits;
      }
      if (this._options.clientMaxWindowBits) {
        params.client_max_window_bits = this._options.clientMaxWindowBits;
      } else if (this._options.clientMaxWindowBits == null) {
        params.client_max_window_bits = true;
      }
      return params;
    }
    accept(configurations) {
      configurations = this.normalizeParams(configurations);
      this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
      return this.params;
    }
    cleanup() {
      if (this._inflate) {
        this._inflate.close();
        this._inflate = null;
      }
      if (this._deflate) {
        const callback = this._deflate[kCallback];
        this._deflate.close();
        this._deflate = null;
        if (callback) {
          callback(new Error("The deflate stream was closed while data was being processed"));
        }
      }
    }
    acceptAsServer(offers) {
      const opts2 = this._options;
      const accepted = offers.find((params) => {
        if (opts2.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts2.serverMaxWindowBits === false || typeof opts2.serverMaxWindowBits === "number" && opts2.serverMaxWindowBits > params.server_max_window_bits) || typeof opts2.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts2.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
          return false;
        }
        return true;
      });
      if (!accepted) {
        throw new Error("None of the extension offers can be accepted");
      }
      if (opts2.serverNoContextTakeover) {
        accepted.server_no_context_takeover = true;
      }
      if (opts2.clientNoContextTakeover) {
        accepted.client_no_context_takeover = true;
      }
      if (typeof opts2.serverMaxWindowBits === "number") {
        accepted.server_max_window_bits = opts2.serverMaxWindowBits;
      }
      if (typeof opts2.clientMaxWindowBits === "number") {
        accepted.client_max_window_bits = opts2.clientMaxWindowBits;
      } else if (accepted.client_max_window_bits === true || opts2.clientMaxWindowBits === false) {
        delete accepted.client_max_window_bits;
      }
      return accepted;
    }
    acceptAsClient(response) {
      if (response.length > 1) {
        throw new Error("Multiple extension negotiation responses");
      }
      const params = response[0];
      if (!params.client_no_context_takeover) {
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
      } else if (this._options.clientNoContextTakeover === false) {
        throw new Error('Unexpected parameter "client_no_context_takeover"');
      }
      if (this._options.serverNoContextTakeover && !params.server_no_context_takeover) {
        throw new Error('Missing parameter "server_no_context_takeover"');
      }
      if (!params.client_max_window_bits) {
        if (typeof this._options.clientMaxWindowBits === "number") {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        }
      } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
        throw new Error('Unexpected or invalid parameter "client_max_window_bits"');
      }
      if (typeof this._options.serverMaxWindowBits === "number" && (!params.server_max_window_bits || params.server_max_window_bits > this._options.serverMaxWindowBits)) {
        throw new Error('Missing or invalid parameter "server_max_window_bits"');
      }
      return params;
    }
    normalizeParams(configurations) {
      configurations.forEach((params) => {
        Object.keys(params).forEach((key) => {
          let value = params[key];
          if (value.length > 1) {
            throw new Error(`Parameter "${key}" must have only a single value`);
          }
          value = value[0];
          if (key === "client_max_window_bits") {
            if (value !== true) {
              if (!windowBitsRegex.test(value)) {
                throw new TypeError(`Invalid value for parameter "${key}": ${value}`);
              }
              value = +value;
            } else if (!this._isServer) {
              throw new TypeError(`Invalid value for parameter "${key}": ${value}`);
            }
          } else if (key === "server_max_window_bits") {
            if (!windowBitsRegex.test(value)) {
              throw new TypeError(`Invalid value for parameter "${key}": ${value}`);
            }
            value = +value;
          } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
            if (value !== true) {
              throw new TypeError(`Invalid value for parameter "${key}": ${value}`);
            }
          } else {
            throw new Error(`Unknown parameter "${key}"`);
          }
          params[key] = value;
        });
      });
      return configurations;
    }
    decompress(data, fin, callback) {
      zlibLimiter.add((done) => {
        this._decompress(data, fin, (err, result) => {
          done();
          callback(err, result);
        });
      });
    }
    compress(data, fin, callback) {
      zlibLimiter.add((done) => {
        this._compress(data, fin, (err, result) => {
          done();
          callback(err, result);
        });
      });
    }
    _decompress(data, fin, callback) {
      const endpoint = this._isServer ? "client" : "server";
      if (!this._inflate) {
        const key = `${endpoint}_max_window_bits`;
        const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
        this._inflate = zlib.createInflateRaw({
          ...this._options.zlibInflateOptions,
          windowBits
        });
        this._inflate[kPerMessageDeflate] = this;
        this._inflate[kTotalLength] = 0;
        this._inflate[kBuffers] = [];
        this._inflate.on("error", inflateOnError);
        this._inflate.on("data", inflateOnData);
      }
      this._inflate[kCallback] = callback;
      this._inflate.write(data);
      if (fin)
        this._inflate.write(TRAILER);
      this._inflate.flush(() => {
        const err = this._inflate[kError];
        if (err) {
          this._inflate.close();
          this._inflate = null;
          callback(err);
          return;
        }
        const concat2 = fin ? bufferUtil.concat : bufferUtil.concatSlow;
        const data = concat2(this._inflate[kBuffers], this._inflate[kTotalLength]);
        if (this._inflate._readableState.endEmitted) {
          this._inflate.close();
          this._inflate = null;
        } else {
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._inflate.reset();
          }
        }
        callback(null, data);
      });
    }
    _compress(data, fin, callback) {
      const endpoint = this._isServer ? "server" : "client";
      if (!this._deflate) {
        const key = `${endpoint}_max_window_bits`;
        const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
        this._deflate = zlib.createDeflateRaw({
          ...this._options.zlibDeflateOptions,
          windowBits
        });
        this._deflate[kTotalLength] = 0;
        this._deflate[kBuffers] = [];
        this._deflate.on("data", deflateOnData);
      }
      this._deflate[kCallback] = callback;
      this._deflate.write(data);
      this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
        if (!this._deflate) {
          return;
        }
        let data = bufferUtil.concat(this._deflate[kBuffers], this._deflate[kTotalLength]);
        if (fin) {
          data = new FastBuffer(data.buffer, data.byteOffset, data.length - 4);
        }
        this._deflate[kCallback] = null;
        this._deflate[kTotalLength] = 0;
        this._deflate[kBuffers] = [];
        if (fin && this.params[`${endpoint}_no_context_takeover`]) {
          this._deflate.reset();
        }
        callback(null, data);
      });
    }
  }
  module.exports = PerMessageDeflate;
  function deflateOnData(chunk) {
    this[kBuffers].push(chunk);
    this[kTotalLength] += chunk.length;
  }
  function inflateOnData(chunk) {
    this[kTotalLength] += chunk.length;
    if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
      this[kBuffers].push(chunk);
      return;
    }
    this[kError] = new RangeError("Max payload size exceeded");
    this[kError].code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
    this[kError][kStatusCode] = 1009;
    this.removeListener("data", inflateOnData);
    this.reset();
  }
  function inflateOnError(err) {
    this[kPerMessageDeflate]._inflate = null;
    if (this[kError]) {
      this[kCallback](this[kError]);
      return;
    }
    err[kStatusCode] = 1007;
    this[kCallback](err);
  }
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/validation.js
var require_validation = __commonJS(function(exports, module) {
  var { isUtf8 } = __require("buffer");
  var { hasBlob } = require_constants();
  var tokenChars = [
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    0,
    1,
    1,
    1,
    1,
    1,
    0,
    0,
    1,
    1,
    0,
    1,
    1,
    0,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    0,
    0,
    0,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    0,
    1,
    0,
    1,
    0
  ];
  function isValidStatusCode(code2) {
    return code2 >= 1000 && code2 <= 1014 && code2 !== 1004 && code2 !== 1005 && code2 !== 1006 || code2 >= 3000 && code2 <= 4999;
  }
  function _isValidUTF8(buf) {
    const len = buf.length;
    let i = 0;
    while (i < len) {
      if ((buf[i] & 128) === 0) {
        i++;
      } else if ((buf[i] & 224) === 192) {
        if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
          return false;
        }
        i += 2;
      } else if ((buf[i] & 240) === 224) {
        if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || buf[i] === 237 && (buf[i + 1] & 224) === 160) {
          return false;
        }
        i += 3;
      } else if ((buf[i] & 248) === 240) {
        if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
          return false;
        }
        i += 4;
      } else {
        return false;
      }
    }
    return true;
  }
  function isBlob(value) {
    return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
  }
  module.exports = {
    isBlob,
    isValidStatusCode,
    isValidUTF8: _isValidUTF8,
    tokenChars
  };
  if (isUtf8) {
    module.exports.isValidUTF8 = function(buf) {
      return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
    };
  } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
    try {
      const isValidUTF8 = (()=>{throw new Error("Cannot require module "+"utf-8-validate");})();
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
      };
    } catch (e) {}
  }
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/receiver.js
var require_receiver = __commonJS(function(exports, module) {
  var { Writable } = __require("stream");
  var PerMessageDeflate = require_permessage_deflate();
  var {
    BINARY_TYPES,
    EMPTY_BUFFER,
    kStatusCode,
    kWebSocket
  } = require_constants();
  var { concat, toArrayBuffer, unmask } = require_buffer_util();
  var { isValidStatusCode, isValidUTF8 } = require_validation();
  var FastBuffer = Buffer[Symbol.species];
  var GET_INFO = 0;
  var GET_PAYLOAD_LENGTH_16 = 1;
  var GET_PAYLOAD_LENGTH_64 = 2;
  var GET_MASK = 3;
  var GET_DATA = 4;
  var INFLATING = 5;
  var DEFER_EVENT = 6;

  class Receiver extends Writable {
    constructor(options = {}) {
      super();
      this._allowSynchronousEvents = options.allowSynchronousEvents !== undefined ? options.allowSynchronousEvents : true;
      this._binaryType = options.binaryType || BINARY_TYPES[0];
      this._extensions = options.extensions || {};
      this._isServer = !!options.isServer;
      this._maxBufferedChunks = options.maxBufferedChunks | 0;
      this._maxFragments = options.maxFragments | 0;
      this._maxPayload = options.maxPayload | 0;
      this._skipUTF8Validation = !!options.skipUTF8Validation;
      this[kWebSocket] = undefined;
      this._bufferedBytes = 0;
      this._buffers = [];
      this._compressed = false;
      this._payloadLength = 0;
      this._mask = undefined;
      this._fragmented = 0;
      this._masked = false;
      this._fin = false;
      this._opcode = 0;
      this._totalPayloadLength = 0;
      this._messageLength = 0;
      this._numFragments = 0;
      this._fragments = [];
      this._errored = false;
      this._loop = false;
      this._state = GET_INFO;
    }
    _write(chunk, encoding, cb) {
      if (this._errored || this._opcode === 8 && this._state === GET_INFO) {
        cb();
        return;
      }
      if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
        cb(this.createError(RangeError, "Too many buffered chunks", false, 1008, "WS_ERR_TOO_MANY_BUFFERED_PARTS"));
        return;
      }
      this._bufferedBytes += chunk.length;
      this._buffers.push(chunk);
      this.startLoop(cb);
    }
    consume(n) {
      this._bufferedBytes -= n;
      if (n === this._buffers[0].length) {
        const buf = this._buffers.shift();
        if (!this._fin && !this._compressed && this._state === GET_DATA && buf.length !== buf.buffer.byteLength) {
          const dst = Buffer.allocUnsafeSlow(n);
          dst.set(buf);
          return dst;
        }
        return buf;
      }
      if (n < this._buffers[0].length) {
        const buf = this._buffers[0];
        this._buffers[0] = new FastBuffer(buf.buffer, buf.byteOffset + n, buf.length - n);
        if (!this._fin && !this._compressed && this._state === GET_DATA) {
          const dst = Buffer.allocUnsafeSlow(n);
          dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n));
          return dst;
        }
        return new FastBuffer(buf.buffer, buf.byteOffset, n);
      }
      let dst;
      if (!this._fin && !this._compressed && this._state === GET_DATA) {
        dst = Buffer.allocUnsafeSlow(n);
      } else {
        dst = Buffer.allocUnsafe(n);
      }
      do {
        const buf = this._buffers[0];
        const offset = dst.length - n;
        if (n >= buf.length) {
          dst.set(this._buffers.shift(), offset);
        } else {
          dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
          this._buffers[0] = new FastBuffer(buf.buffer, buf.byteOffset + n, buf.length - n);
        }
        n -= buf.length;
      } while (n > 0);
      return dst;
    }
    startLoop(cb) {
      this._loop = true;
      do {
        switch (this._state) {
          case GET_INFO:
            this.getInfo(cb);
            break;
          case GET_PAYLOAD_LENGTH_16:
            this.getPayloadLength16(cb);
            break;
          case GET_PAYLOAD_LENGTH_64:
            this.getPayloadLength64(cb);
            break;
          case GET_MASK:
            this.getMask();
            break;
          case GET_DATA:
            this.getData(cb);
            break;
          case INFLATING:
          case DEFER_EVENT:
            this._loop = false;
            return;
        }
      } while (this._loop);
      if (!this._errored)
        cb();
    }
    getInfo(cb) {
      if (this._bufferedBytes < 2) {
        this._loop = false;
        return;
      }
      let buf = this._buffers[0];
      if (buf.length > 2) {
        this._bufferedBytes -= 2;
        this._buffers[0] = new FastBuffer(buf.buffer, buf.byteOffset + 2, buf.length - 2);
      } else {
        buf = this.consume(2);
      }
      if ((buf[0] & 48) !== 0) {
        const error = this.createError(RangeError, "RSV2 and RSV3 must be clear", true, 1002, "WS_ERR_UNEXPECTED_RSV_2_3");
        cb(error);
        return;
      }
      const compressed = (buf[0] & 64) === 64;
      if (compressed && !this._extensions[PerMessageDeflate.extensionName]) {
        const error = this.createError(RangeError, "RSV1 must be clear", true, 1002, "WS_ERR_UNEXPECTED_RSV_1");
        cb(error);
        return;
      }
      this._fin = (buf[0] & 128) === 128;
      this._opcode = buf[0] & 15;
      this._payloadLength = buf[1] & 127;
      if (this._opcode === 0) {
        if (compressed) {
          const error = this.createError(RangeError, "RSV1 must be clear", true, 1002, "WS_ERR_UNEXPECTED_RSV_1");
          cb(error);
          return;
        }
        if (!this._fragmented) {
          const error = this.createError(RangeError, "invalid opcode 0", true, 1002, "WS_ERR_INVALID_OPCODE");
          cb(error);
          return;
        }
        this._opcode = this._fragmented;
      } else if (this._opcode === 1 || this._opcode === 2) {
        if (this._fragmented) {
          const error = this.createError(RangeError, `invalid opcode ${this._opcode}`, true, 1002, "WS_ERR_INVALID_OPCODE");
          cb(error);
          return;
        }
        this._compressed = compressed;
      } else if (this._opcode > 7 && this._opcode < 11) {
        if (!this._fin) {
          const error = this.createError(RangeError, "FIN must be set", true, 1002, "WS_ERR_EXPECTED_FIN");
          cb(error);
          return;
        }
        if (compressed) {
          const error = this.createError(RangeError, "RSV1 must be clear", true, 1002, "WS_ERR_UNEXPECTED_RSV_1");
          cb(error);
          return;
        }
        if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
          const error = this.createError(RangeError, `invalid payload length ${this._payloadLength}`, true, 1002, "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH");
          cb(error);
          return;
        }
      } else {
        const error = this.createError(RangeError, `invalid opcode ${this._opcode}`, true, 1002, "WS_ERR_INVALID_OPCODE");
        cb(error);
        return;
      }
      if (!this._fin && !this._fragmented)
        this._fragmented = this._opcode;
      this._masked = (buf[1] & 128) === 128;
      if (this._isServer) {
        if (!this._masked) {
          const error = this.createError(RangeError, "MASK must be set", true, 1002, "WS_ERR_EXPECTED_MASK");
          cb(error);
          return;
        }
      } else if (this._masked) {
        const error = this.createError(RangeError, "MASK must be clear", true, 1002, "WS_ERR_UNEXPECTED_MASK");
        cb(error);
        return;
      }
      if (this._payloadLength === 126)
        this._state = GET_PAYLOAD_LENGTH_16;
      else if (this._payloadLength === 127)
        this._state = GET_PAYLOAD_LENGTH_64;
      else
        this.haveLength(cb);
    }
    getPayloadLength16(cb) {
      if (this._bufferedBytes < 2) {
        this._loop = false;
        return;
      }
      this._payloadLength = this.consume(2).readUInt16BE(0);
      this.haveLength(cb);
    }
    getPayloadLength64(cb) {
      if (this._bufferedBytes < 8) {
        this._loop = false;
        return;
      }
      const buf = this.consume(8);
      const num = buf.readUInt32BE(0);
      if (num > Math.pow(2, 53 - 32) - 1) {
        const error = this.createError(RangeError, "Unsupported WebSocket frame: payload length > 2^53 - 1", false, 1009, "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH");
        cb(error);
        return;
      }
      this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
      this.haveLength(cb);
    }
    haveLength(cb) {
      if (this._payloadLength && this._opcode < 8) {
        this._totalPayloadLength += this._payloadLength;
        if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
          const error = this.createError(RangeError, "Max payload size exceeded", false, 1009, "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH");
          cb(error);
          return;
        }
      }
      if (this._masked)
        this._state = GET_MASK;
      else
        this._state = GET_DATA;
    }
    getMask() {
      if (this._bufferedBytes < 4) {
        this._loop = false;
        return;
      }
      this._mask = this.consume(4);
      this._state = GET_DATA;
    }
    getData(cb) {
      let data = EMPTY_BUFFER;
      if (this._payloadLength) {
        if (this._bufferedBytes < this._payloadLength) {
          this._loop = false;
          return;
        }
        data = this.consume(this._payloadLength);
        if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
          unmask(data, this._mask);
        }
      }
      this._mask = undefined;
      if (this._opcode > 7) {
        this.controlMessage(data, cb);
        return;
      }
      if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
        const error = this.createError(RangeError, "Too many message fragments", false, 1008, "WS_ERR_TOO_MANY_BUFFERED_PARTS");
        cb(error);
        return;
      }
      if (this._compressed) {
        this._state = INFLATING;
        this.decompress(data, cb);
        return;
      }
      if (data.length) {
        this._messageLength = this._totalPayloadLength;
        this._fragments.push(data);
      }
      this.dataMessage(cb);
    }
    decompress(data, cb) {
      const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
      perMessageDeflate.decompress(data, this._fin, (err, buf) => {
        if (err)
          return cb(err);
        if (buf.length) {
          this._messageLength += buf.length;
          if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(RangeError, "Max payload size exceeded", false, 1009, "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH");
            cb(error);
            return;
          }
          this._fragments.push(buf);
        }
        this.dataMessage(cb);
        if (this._state === GET_INFO)
          this.startLoop(cb);
      });
    }
    dataMessage(cb) {
      if (!this._fin) {
        this._state = GET_INFO;
        return;
      }
      const messageLength = this._messageLength;
      const fragments = this._fragments;
      this._totalPayloadLength = 0;
      this._messageLength = 0;
      this._fragmented = 0;
      this._numFragments = 0;
      this._fragments = [];
      if (this._opcode === 2) {
        let data;
        if (this._binaryType === "nodebuffer") {
          data = concat(fragments, messageLength);
        } else if (this._binaryType === "arraybuffer") {
          data = toArrayBuffer(concat(fragments, messageLength));
        } else if (this._binaryType === "blob") {
          data = new Blob(fragments);
        } else {
          data = fragments;
        }
        if (this._allowSynchronousEvents) {
          this.emit("message", data, true);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit("message", data, true);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      } else {
        const buf = concat(fragments, messageLength);
        if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
          const error = this.createError(Error, "invalid UTF-8 sequence", true, 1007, "WS_ERR_INVALID_UTF8");
          cb(error);
          return;
        }
        if (this._state === INFLATING || this._allowSynchronousEvents) {
          this.emit("message", buf, false);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit("message", buf, false);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
    }
    controlMessage(data, cb) {
      if (this._opcode === 8) {
        if (data.length === 0) {
          this._loop = false;
          this.emit("conclude", 1005, EMPTY_BUFFER);
          this.end();
        } else {
          const code2 = data.readUInt16BE(0);
          if (!isValidStatusCode(code2)) {
            const error = this.createError(RangeError, `invalid status code ${code2}`, true, 1002, "WS_ERR_INVALID_CLOSE_CODE");
            cb(error);
            return;
          }
          const buf = new FastBuffer(data.buffer, data.byteOffset + 2, data.length - 2);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(Error, "invalid UTF-8 sequence", true, 1007, "WS_ERR_INVALID_UTF8");
            cb(error);
            return;
          }
          this._loop = false;
          this.emit("conclude", code2, buf);
          this.end();
        }
        this._state = GET_INFO;
        return;
      }
      if (this._allowSynchronousEvents) {
        this.emit(this._opcode === 9 ? "ping" : "pong", data);
        this._state = GET_INFO;
      } else {
        this._state = DEFER_EVENT;
        setImmediate(() => {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
          this.startLoop(cb);
        });
      }
    }
    createError(ErrorCtor, message, prefix, statusCode, errorCode) {
      this._loop = false;
      this._errored = true;
      const err = new ErrorCtor(prefix ? `Invalid WebSocket frame: ${message}` : message);
      Error.captureStackTrace(err, this.createError);
      err.code = errorCode;
      err[kStatusCode] = statusCode;
      return err;
    }
  }
  module.exports = Receiver;
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/sender.js
var require_sender = __commonJS(function(exports, module) {
  var { Duplex } = __require("stream");
  var { randomFillSync } = __require("crypto");
  var {
    types: { isUint8Array }
  } = __require("util");
  var PerMessageDeflate = require_permessage_deflate();
  var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
  var { isBlob, isValidStatusCode } = require_validation();
  var { mask: applyMask, toBuffer } = require_buffer_util();
  var kByteLength = Symbol("kByteLength");
  var maskBuffer = Buffer.alloc(4);
  var RANDOM_POOL_SIZE = 8 * 1024;
  var randomPool;
  var randomPoolPointer = RANDOM_POOL_SIZE;
  var DEFAULT = 0;
  var DEFLATING = 1;
  var GET_BLOB_DATA = 2;

  class Sender {
    constructor(socket, extensions, generateMask) {
      this._extensions = extensions || {};
      if (generateMask) {
        this._generateMask = generateMask;
        this._maskBuffer = Buffer.alloc(4);
      }
      this._socket = socket;
      this._firstFragment = true;
      this._compress = false;
      this._bufferedBytes = 0;
      this._queue = [];
      this._state = DEFAULT;
      this.onerror = NOOP;
      this[kWebSocket] = undefined;
    }
    static frame(data, options) {
      let mask;
      let merge = false;
      let offset = 2;
      let skipMasking = false;
      if (options.mask) {
        mask = options.maskBuffer || maskBuffer;
        if (options.generateMask) {
          options.generateMask(mask);
        } else {
          if (randomPoolPointer === RANDOM_POOL_SIZE) {
            if (randomPool === undefined) {
              randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
            }
            randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
            randomPoolPointer = 0;
          }
          mask[0] = randomPool[randomPoolPointer++];
          mask[1] = randomPool[randomPoolPointer++];
          mask[2] = randomPool[randomPoolPointer++];
          mask[3] = randomPool[randomPoolPointer++];
        }
        skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
        offset = 6;
      }
      let dataLength;
      if (typeof data === "string") {
        if ((!options.mask || skipMasking) && options[kByteLength] !== undefined) {
          dataLength = options[kByteLength];
        } else {
          data = Buffer.from(data);
          dataLength = data.length;
        }
      } else {
        dataLength = data.length;
        merge = options.mask && options.readOnly && !skipMasking;
      }
      let payloadLength = dataLength;
      if (dataLength >= 65536) {
        offset += 8;
        payloadLength = 127;
      } else if (dataLength > 125) {
        offset += 2;
        payloadLength = 126;
      }
      const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
      target[0] = options.fin ? options.opcode | 128 : options.opcode;
      if (options.rsv1)
        target[0] |= 64;
      target[1] = payloadLength;
      if (payloadLength === 126) {
        target.writeUInt16BE(dataLength, 2);
      } else if (payloadLength === 127) {
        target[2] = target[3] = 0;
        target.writeUIntBE(dataLength, 4, 6);
      }
      if (!options.mask) {
        return dataLength ? [target, data] : [target];
      }
      target[1] |= 128;
      target[offset - 4] = mask[0];
      target[offset - 3] = mask[1];
      target[offset - 2] = mask[2];
      target[offset - 1] = mask[3];
      if (!dataLength)
        return [target];
      if (skipMasking)
        return [target, data];
      if (merge) {
        applyMask(data, mask, target, offset, dataLength);
        return [target];
      }
      applyMask(data, mask, data, 0, dataLength);
      return [target, data];
    }
    close(code2, data, mask, cb) {
      let buf;
      if (code2 === undefined) {
        buf = EMPTY_BUFFER;
      } else if (typeof code2 !== "number" || !isValidStatusCode(code2)) {
        throw new TypeError("First argument must be a valid error code number");
      } else if (data === undefined || !data.length) {
        buf = Buffer.allocUnsafe(2);
        buf.writeUInt16BE(code2, 0);
      } else {
        const length = Buffer.byteLength(data);
        if (length > 123) {
          throw new RangeError("The message must not be greater than 123 bytes");
        }
        buf = Buffer.allocUnsafe(2 + length);
        buf.writeUInt16BE(code2, 0);
        if (typeof data === "string") {
          buf.write(data, 2);
        } else if (isUint8Array(data)) {
          buf.set(data, 2);
        } else {
          throw new TypeError("Second argument must be a string or a Uint8Array");
        }
      }
      const options = {
        [kByteLength]: buf.length,
        fin: true,
        generateMask: this._generateMask,
        mask,
        maskBuffer: this._maskBuffer,
        opcode: 8,
        readOnly: false,
        rsv1: false
      };
      if (this._state !== DEFAULT) {
        this.enqueue([this.dispatch, buf, false, options, cb]);
      } else {
        this.sendFrame(Sender.frame(buf, options), cb);
      }
    }
    ping(data, mask, cb) {
      let byteLength;
      let readOnly;
      if (typeof data === "string") {
        byteLength = Buffer.byteLength(data);
        readOnly = false;
      } else if (isBlob(data)) {
        byteLength = data.size;
        readOnly = false;
      } else {
        data = toBuffer(data);
        byteLength = data.length;
        readOnly = toBuffer.readOnly;
      }
      if (byteLength > 125) {
        throw new RangeError("The data size must not be greater than 125 bytes");
      }
      const options = {
        [kByteLength]: byteLength,
        fin: true,
        generateMask: this._generateMask,
        mask,
        maskBuffer: this._maskBuffer,
        opcode: 9,
        readOnly,
        rsv1: false
      };
      if (isBlob(data)) {
        if (this._state !== DEFAULT) {
          this.enqueue([this.getBlobData, data, false, options, cb]);
        } else {
          this.getBlobData(data, false, options, cb);
        }
      } else if (this._state !== DEFAULT) {
        this.enqueue([this.dispatch, data, false, options, cb]);
      } else {
        this.sendFrame(Sender.frame(data, options), cb);
      }
    }
    pong(data, mask, cb) {
      let byteLength;
      let readOnly;
      if (typeof data === "string") {
        byteLength = Buffer.byteLength(data);
        readOnly = false;
      } else if (isBlob(data)) {
        byteLength = data.size;
        readOnly = false;
      } else {
        data = toBuffer(data);
        byteLength = data.length;
        readOnly = toBuffer.readOnly;
      }
      if (byteLength > 125) {
        throw new RangeError("The data size must not be greater than 125 bytes");
      }
      const options = {
        [kByteLength]: byteLength,
        fin: true,
        generateMask: this._generateMask,
        mask,
        maskBuffer: this._maskBuffer,
        opcode: 10,
        readOnly,
        rsv1: false
      };
      if (isBlob(data)) {
        if (this._state !== DEFAULT) {
          this.enqueue([this.getBlobData, data, false, options, cb]);
        } else {
          this.getBlobData(data, false, options, cb);
        }
      } else if (this._state !== DEFAULT) {
        this.enqueue([this.dispatch, data, false, options, cb]);
      } else {
        this.sendFrame(Sender.frame(data, options), cb);
      }
    }
    send(data, options, cb) {
      const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
      let opcode = options.binary ? 2 : 1;
      let rsv1 = options.compress;
      let byteLength;
      let readOnly;
      if (typeof data === "string") {
        byteLength = Buffer.byteLength(data);
        readOnly = false;
      } else if (isBlob(data)) {
        byteLength = data.size;
        readOnly = false;
      } else {
        data = toBuffer(data);
        byteLength = data.length;
        readOnly = toBuffer.readOnly;
      }
      if (this._firstFragment) {
        this._firstFragment = false;
        if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
          rsv1 = byteLength >= perMessageDeflate._threshold;
        }
        this._compress = rsv1;
      } else {
        rsv1 = false;
        opcode = 0;
      }
      if (options.fin)
        this._firstFragment = true;
      const opts2 = {
        [kByteLength]: byteLength,
        fin: options.fin,
        generateMask: this._generateMask,
        mask: options.mask,
        maskBuffer: this._maskBuffer,
        opcode,
        readOnly,
        rsv1
      };
      if (isBlob(data)) {
        if (this._state !== DEFAULT) {
          this.enqueue([this.getBlobData, data, this._compress, opts2, cb]);
        } else {
          this.getBlobData(data, this._compress, opts2, cb);
        }
      } else if (this._state !== DEFAULT) {
        this.enqueue([this.dispatch, data, this._compress, opts2, cb]);
      } else {
        this.dispatch(data, this._compress, opts2, cb);
      }
    }
    getBlobData(blob, compress, options, cb) {
      this._bufferedBytes += options[kByteLength];
      this._state = GET_BLOB_DATA;
      blob.arrayBuffer().then((arrayBuffer) => {
        if (this._socket.destroyed) {
          const err = new Error("The socket was closed while the blob was being read");
          process.nextTick(callCallbacks, this, err, cb);
          return;
        }
        this._bufferedBytes -= options[kByteLength];
        const data = toBuffer(arrayBuffer);
        if (!compress) {
          this._state = DEFAULT;
          this.sendFrame(Sender.frame(data, options), cb);
          this.dequeue();
        } else {
          this.dispatch(data, compress, options, cb);
        }
      }).catch((err) => {
        process.nextTick(onError, this, err, cb);
      });
    }
    dispatch(data, compress, options, cb) {
      if (!compress) {
        this.sendFrame(Sender.frame(data, options), cb);
        return;
      }
      const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
      this._bufferedBytes += options[kByteLength];
      this._state = DEFLATING;
      perMessageDeflate.compress(data, options.fin, (_, buf) => {
        if (this._socket.destroyed) {
          const err = new Error("The socket was closed while data was being compressed");
          callCallbacks(this, err, cb);
          return;
        }
        this._bufferedBytes -= options[kByteLength];
        this._state = DEFAULT;
        options.readOnly = false;
        this.sendFrame(Sender.frame(buf, options), cb);
        this.dequeue();
      });
    }
    dequeue() {
      while (this._state === DEFAULT && this._queue.length) {
        const params = this._queue.shift();
        this._bufferedBytes -= params[3][kByteLength];
        Reflect.apply(params[0], this, params.slice(1));
      }
    }
    enqueue(params) {
      this._bufferedBytes += params[3][kByteLength];
      this._queue.push(params);
    }
    sendFrame(list, cb) {
      if (list.length === 2) {
        this._socket.cork();
        this._socket.write(list[0]);
        this._socket.write(list[1], cb);
        this._socket.uncork();
      } else {
        this._socket.write(list[0], cb);
      }
    }
  }
  module.exports = Sender;
  function callCallbacks(sender, err, cb) {
    if (typeof cb === "function")
      cb(err);
    for (let i = 0;i < sender._queue.length; i++) {
      const params = sender._queue[i];
      const callback = params[params.length - 1];
      if (typeof callback === "function")
        callback(err);
    }
  }
  function onError(sender, err, cb) {
    callCallbacks(sender, err, cb);
    sender.onerror(err);
  }
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/event-target.js
var require_event_target = __commonJS(function(exports, module) {
  var { kForOnEventAttribute, kListener } = require_constants();
  var kCode = Symbol("kCode");
  var kData = Symbol("kData");
  var kError = Symbol("kError");
  var kMessage = Symbol("kMessage");
  var kReason = Symbol("kReason");
  var kTarget = Symbol("kTarget");
  var kType = Symbol("kType");
  var kWasClean = Symbol("kWasClean");

  class Event {
    constructor(type) {
      this[kTarget] = null;
      this[kType] = type;
    }
    get target() {
      return this[kTarget];
    }
    get type() {
      return this[kType];
    }
  }
  Object.defineProperty(Event.prototype, "target", { enumerable: true });
  Object.defineProperty(Event.prototype, "type", { enumerable: true });

  class CloseEvent extends Event {
    constructor(type, options = {}) {
      super(type);
      this[kCode] = options.code === undefined ? 0 : options.code;
      this[kReason] = options.reason === undefined ? "" : options.reason;
      this[kWasClean] = options.wasClean === undefined ? false : options.wasClean;
    }
    get code() {
      return this[kCode];
    }
    get reason() {
      return this[kReason];
    }
    get wasClean() {
      return this[kWasClean];
    }
  }
  Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
  Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
  Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });

  class ErrorEvent extends Event {
    constructor(type, options = {}) {
      super(type);
      this[kError] = options.error === undefined ? null : options.error;
      this[kMessage] = options.message === undefined ? "" : options.message;
    }
    get error() {
      return this[kError];
    }
    get message() {
      return this[kMessage];
    }
  }
  Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
  Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });

  class MessageEvent extends Event {
    constructor(type, options = {}) {
      super(type);
      this[kData] = options.data === undefined ? null : options.data;
    }
    get data() {
      return this[kData];
    }
  }
  Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
  var EventTarget = {
    addEventListener(type, handler, options = {}) {
      for (const listener of this.listeners(type)) {
        if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
          return;
        }
      }
      let wrapper;
      if (type === "message") {
        wrapper = function onMessage(data, isBinary) {
          const event = new MessageEvent("message", {
            data: isBinary ? data : data.toString()
          });
          event[kTarget] = this;
          callListener(handler, this, event);
        };
      } else if (type === "close") {
        wrapper = function onClose(code2, message) {
          const event = new CloseEvent("close", {
            code: code2,
            reason: message.toString(),
            wasClean: this._closeFrameReceived && this._closeFrameSent
          });
          event[kTarget] = this;
          callListener(handler, this, event);
        };
      } else if (type === "error") {
        wrapper = function onError(error) {
          const event = new ErrorEvent("error", {
            error,
            message: error.message
          });
          event[kTarget] = this;
          callListener(handler, this, event);
        };
      } else if (type === "open") {
        wrapper = function onOpen() {
          const event = new Event("open");
          event[kTarget] = this;
          callListener(handler, this, event);
        };
      } else {
        return;
      }
      wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
      wrapper[kListener] = handler;
      if (options.once) {
        this.once(type, wrapper);
      } else {
        this.on(type, wrapper);
      }
    },
    removeEventListener(type, handler) {
      for (const listener of this.listeners(type)) {
        if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
          this.removeListener(type, listener);
          break;
        }
      }
    }
  };
  module.exports = {
    CloseEvent,
    ErrorEvent,
    Event,
    EventTarget,
    MessageEvent
  };
  function callListener(listener, thisArg, event) {
    if (typeof listener === "object" && listener.handleEvent) {
      listener.handleEvent.call(listener, event);
    } else {
      listener.call(thisArg, event);
    }
  }
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/extension.js
var require_extension = __commonJS(function(exports, module) {
  var { tokenChars } = require_validation();
  function push(dest, name, elem) {
    if (dest[name] === undefined)
      dest[name] = [elem];
    else
      dest[name].push(elem);
  }
  function parse(header) {
    const offers = Object.create(null);
    let params = Object.create(null);
    let mustUnescape = false;
    let isEscaping = false;
    let inQuotes = false;
    let extensionName;
    let paramName;
    let start = -1;
    let code2 = -1;
    let end = -1;
    let i = 0;
    for (;i < header.length; i++) {
      code2 = header.charCodeAt(i);
      if (extensionName === undefined) {
        if (end === -1 && tokenChars[code2] === 1) {
          if (start === -1)
            start = i;
        } else if (i !== 0 && (code2 === 32 || code2 === 9)) {
          if (end === -1 && start !== -1)
            end = i;
        } else if (code2 === 59 || code2 === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1)
            end = i;
          const name = header.slice(start, end);
          if (code2 === 44) {
            push(offers, name, params);
            params = Object.create(null);
          } else {
            extensionName = name;
          }
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      } else if (paramName === undefined) {
        if (end === -1 && tokenChars[code2] === 1) {
          if (start === -1)
            start = i;
        } else if (code2 === 32 || code2 === 9) {
          if (end === -1 && start !== -1)
            end = i;
        } else if (code2 === 59 || code2 === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1)
            end = i;
          push(params, header.slice(start, end), true);
          if (code2 === 44) {
            push(offers, extensionName, params);
            params = Object.create(null);
            extensionName = undefined;
          }
          start = end = -1;
        } else if (code2 === 61 && start !== -1 && end === -1) {
          paramName = header.slice(start, i);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      } else {
        if (isEscaping) {
          if (tokenChars[code2] !== 1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (start === -1)
            start = i;
          else if (!mustUnescape)
            mustUnescape = true;
          isEscaping = false;
        } else if (inQuotes) {
          if (tokenChars[code2] === 1) {
            if (start === -1)
              start = i;
          } else if (code2 === 34 && start !== -1) {
            inQuotes = false;
            end = i;
          } else if (code2 === 92) {
            isEscaping = true;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (code2 === 34 && header.charCodeAt(i - 1) === 61) {
          inQuotes = true;
        } else if (end === -1 && tokenChars[code2] === 1) {
          if (start === -1)
            start = i;
        } else if (start !== -1 && (code2 === 32 || code2 === 9)) {
          if (end === -1)
            end = i;
        } else if (code2 === 59 || code2 === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1)
            end = i;
          let value = header.slice(start, end);
          if (mustUnescape) {
            value = value.replace(/\\/g, "");
            mustUnescape = false;
          }
          push(params, paramName, value);
          if (code2 === 44) {
            push(offers, extensionName, params);
            params = Object.create(null);
            extensionName = undefined;
          }
          paramName = undefined;
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
    }
    if (start === -1 || inQuotes || code2 === 32 || code2 === 9) {
      throw new SyntaxError("Unexpected end of input");
    }
    if (end === -1)
      end = i;
    const token = header.slice(start, end);
    if (extensionName === undefined) {
      push(offers, token, params);
    } else {
      if (paramName === undefined) {
        push(params, token, true);
      } else if (mustUnescape) {
        push(params, paramName, token.replace(/\\/g, ""));
      } else {
        push(params, paramName, token);
      }
      push(offers, extensionName, params);
    }
    return offers;
  }
  function format(extensions) {
    return Object.keys(extensions).map((extension) => {
      let configurations = extensions[extension];
      if (!Array.isArray(configurations))
        configurations = [configurations];
      return configurations.map((params) => {
        return [extension].concat(Object.keys(params).map((k) => {
          let values = params[k];
          if (!Array.isArray(values))
            values = [values];
          return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
        })).join("; ");
      }).join(", ");
    }).join(", ");
  }
  module.exports = { format, parse };
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/websocket.js
var require_websocket = __commonJS(function(exports, module) {
  var EventEmitter = __require("events");
  var https = __require("https");
  var http = __require("http");
  var net = __require("net");
  var querystring = __require("querystring");
  var tls = __require("tls");
  var { randomBytes, createHash } = __require("crypto");
  var { Duplex, Readable } = __require("stream");
  var { URL: URL2 } = __require("url");
  var PerMessageDeflate = require_permessage_deflate();
  var Receiver = require_receiver();
  var Sender = require_sender();
  var { isBlob } = require_validation();
  var {
    BINARY_TYPES,
    CLOSE_TIMEOUT,
    EMPTY_BUFFER,
    GUID,
    kForOnEventAttribute,
    kListener,
    kStatusCode,
    kWebSocket,
    NOOP
  } = require_constants();
  var {
    EventTarget: { addEventListener, removeEventListener }
  } = require_event_target();
  var { format, parse } = require_extension();
  var { toBuffer } = require_buffer_util();
  var kAborted = Symbol("kAborted");
  var protocolVersions = [8, 13];
  var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
  var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;

  class WebSocket extends EventEmitter {
    constructor(address, protocols, options) {
      super();
      this._binaryType = BINARY_TYPES[0];
      this._closeCode = 1006;
      this._closeFrameReceived = false;
      this._closeFrameSent = false;
      this._closeMessage = EMPTY_BUFFER;
      this._closeTimer = null;
      this._errorEmitted = false;
      this._extensions = {};
      this._paused = false;
      this._protocol = "";
      this._readyState = WebSocket.CONNECTING;
      this._receiver = null;
      this._sender = null;
      this._socket = null;
      if (address !== null) {
        this._bufferedAmount = 0;
        this._isServer = false;
        this._redirects = 0;
        if (protocols === undefined) {
          if (!options || options.protocols === undefined) {
            protocols = [];
          } else if (Array.isArray(options.protocols)) {
            protocols = options.protocols;
          } else {
            protocols = [options.protocols];
          }
        } else if (!Array.isArray(protocols)) {
          if (typeof protocols === "object" && protocols !== null) {
            options = protocols;
            if (options.protocols === undefined) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else {
            protocols = [protocols];
          }
        }
        options = initAsClient(this, address, protocols, options);
      } else {
        this._isServer = true;
      }
      if (options.autoPong) {
        this._autoPong = true;
        this._autoPongComplete = () => autoPongComplete(this);
        this._pendingAutoPongs = 0;
        this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
      }
      this._closeTimeout = options.closeTimeout;
    }
    get binaryType() {
      return this._binaryType;
    }
    set binaryType(type) {
      if (!BINARY_TYPES.includes(type))
        return;
      this._binaryType = type;
      if (this._receiver)
        this._receiver._binaryType = type;
    }
    get bufferedAmount() {
      if (!this._socket)
        return this._bufferedAmount;
      return this._socket._writableState.length + this._sender._bufferedBytes;
    }
    get extensions() {
      return Object.keys(this._extensions).join();
    }
    get isPaused() {
      return this._paused;
    }
    get onclose() {
      return null;
    }
    get onerror() {
      return null;
    }
    get onopen() {
      return null;
    }
    get onmessage() {
      return null;
    }
    get protocol() {
      return this._protocol;
    }
    get readyState() {
      return this._readyState;
    }
    get url() {
      return this._url;
    }
    setSocket(socket, head, options) {
      const receiver = new Receiver({
        allowSynchronousEvents: options.allowSynchronousEvents,
        binaryType: this.binaryType,
        extensions: this._extensions,
        isServer: this._isServer,
        maxBufferedChunks: options.maxBufferedChunks,
        maxFragments: options.maxFragments,
        maxPayload: options.maxPayload,
        skipUTF8Validation: options.skipUTF8Validation
      });
      const sender = new Sender(socket, this._extensions, options.generateMask);
      this._receiver = receiver;
      this._sender = sender;
      this._socket = socket;
      receiver[kWebSocket] = this;
      sender[kWebSocket] = this;
      socket[kWebSocket] = this;
      receiver.on("conclude", receiverOnConclude);
      receiver.on("drain", receiverOnDrain);
      receiver.on("error", receiverOnError);
      receiver.on("message", receiverOnMessage);
      receiver.on("ping", receiverOnPing);
      receiver.on("pong", receiverOnPong);
      sender.onerror = senderOnError;
      if (socket.setTimeout)
        socket.setTimeout(0);
      if (socket.setNoDelay)
        socket.setNoDelay();
      if (head.length > 0)
        socket.unshift(head);
      socket.on("close", socketOnClose);
      socket.on("data", socketOnData);
      socket.on("end", socketOnEnd);
      socket.on("error", socketOnError);
      this._readyState = WebSocket.OPEN;
      this.emit("open");
    }
    emitClose() {
      if (!this._socket) {
        this._readyState = WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
        return;
      }
      if (this._extensions[PerMessageDeflate.extensionName]) {
        this._extensions[PerMessageDeflate.extensionName].cleanup();
      }
      this._receiver.removeAllListeners();
      this._readyState = WebSocket.CLOSED;
      this.emit("close", this._closeCode, this._closeMessage);
    }
    close(code2, data) {
      if (this.readyState === WebSocket.CLOSED)
        return;
      if (this.readyState === WebSocket.CONNECTING) {
        const msg = "WebSocket was closed before the connection was established";
        abortHandshake(this, this._req, msg);
        return;
      }
      if (this.readyState === WebSocket.CLOSING) {
        if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
          this._socket.end();
        }
        return;
      }
      this._sender.close(code2, data, !this._isServer, (err) => {
        if (err)
          return;
        this._closeFrameSent = true;
        if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
          this._socket.end();
        }
      });
      this._readyState = WebSocket.CLOSING;
      setCloseTimer(this);
    }
    pause() {
      if (this.readyState === WebSocket.CONNECTING || this.readyState === WebSocket.CLOSED) {
        return;
      }
      this._paused = true;
      this._socket.pause();
    }
    ping(data, mask, cb) {
      if (this.readyState === WebSocket.CONNECTING) {
        throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
      }
      if (typeof data === "function") {
        cb = data;
        data = mask = undefined;
      } else if (typeof mask === "function") {
        cb = mask;
        mask = undefined;
      }
      if (typeof data === "number")
        data = data.toString();
      if (this.readyState !== WebSocket.OPEN) {
        sendAfterClose(this, data, cb);
        return;
      }
      if (mask === undefined)
        mask = !this._isServer;
      this._sender.ping(data || EMPTY_BUFFER, mask, cb);
    }
    pong(data, mask, cb) {
      if (this.readyState === WebSocket.CONNECTING) {
        throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
      }
      if (typeof data === "function") {
        cb = data;
        data = mask = undefined;
      } else if (typeof mask === "function") {
        cb = mask;
        mask = undefined;
      }
      if (typeof data === "number")
        data = data.toString();
      if (this.readyState !== WebSocket.OPEN) {
        sendAfterClose(this, data, cb);
        return;
      }
      if (mask === undefined)
        mask = !this._isServer;
      this._sender.pong(data || EMPTY_BUFFER, mask, cb);
    }
    resume() {
      if (this.readyState === WebSocket.CONNECTING || this.readyState === WebSocket.CLOSED) {
        return;
      }
      this._paused = false;
      if (!this._receiver._writableState.needDrain)
        this._socket.resume();
    }
    send(data, options, cb) {
      if (this.readyState === WebSocket.CONNECTING) {
        throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
      }
      if (typeof options === "function") {
        cb = options;
        options = {};
      }
      if (typeof data === "number")
        data = data.toString();
      if (this.readyState !== WebSocket.OPEN) {
        sendAfterClose(this, data, cb);
        return;
      }
      const opts2 = {
        binary: typeof data !== "string",
        mask: !this._isServer,
        compress: true,
        fin: true,
        ...options
      };
      if (!this._extensions[PerMessageDeflate.extensionName]) {
        opts2.compress = false;
      }
      this._sender.send(data || EMPTY_BUFFER, opts2, cb);
    }
    terminate() {
      if (this.readyState === WebSocket.CLOSED)
        return;
      if (this.readyState === WebSocket.CONNECTING) {
        const msg = "WebSocket was closed before the connection was established";
        abortHandshake(this, this._req, msg);
        return;
      }
      if (this._socket) {
        this._readyState = WebSocket.CLOSING;
        this._socket.destroy();
      }
    }
  }
  Object.defineProperty(WebSocket, "CONNECTING", {
    enumerable: true,
    value: readyStates.indexOf("CONNECTING")
  });
  Object.defineProperty(WebSocket.prototype, "CONNECTING", {
    enumerable: true,
    value: readyStates.indexOf("CONNECTING")
  });
  Object.defineProperty(WebSocket, "OPEN", {
    enumerable: true,
    value: readyStates.indexOf("OPEN")
  });
  Object.defineProperty(WebSocket.prototype, "OPEN", {
    enumerable: true,
    value: readyStates.indexOf("OPEN")
  });
  Object.defineProperty(WebSocket, "CLOSING", {
    enumerable: true,
    value: readyStates.indexOf("CLOSING")
  });
  Object.defineProperty(WebSocket.prototype, "CLOSING", {
    enumerable: true,
    value: readyStates.indexOf("CLOSING")
  });
  Object.defineProperty(WebSocket, "CLOSED", {
    enumerable: true,
    value: readyStates.indexOf("CLOSED")
  });
  Object.defineProperty(WebSocket.prototype, "CLOSED", {
    enumerable: true,
    value: readyStates.indexOf("CLOSED")
  });
  [
    "binaryType",
    "bufferedAmount",
    "extensions",
    "isPaused",
    "protocol",
    "readyState",
    "url"
  ].forEach((property) => {
    Object.defineProperty(WebSocket.prototype, property, { enumerable: true });
  });
  ["open", "error", "close", "message"].forEach((method) => {
    Object.defineProperty(WebSocket.prototype, `on${method}`, {
      enumerable: true,
      get() {
        for (const listener of this.listeners(method)) {
          if (listener[kForOnEventAttribute])
            return listener[kListener];
        }
        return null;
      },
      set(handler) {
        for (const listener of this.listeners(method)) {
          if (listener[kForOnEventAttribute]) {
            this.removeListener(method, listener);
            break;
          }
        }
        if (typeof handler !== "function")
          return;
        this.addEventListener(method, handler, {
          [kForOnEventAttribute]: true
        });
      }
    });
  });
  WebSocket.prototype.addEventListener = addEventListener;
  WebSocket.prototype.removeEventListener = removeEventListener;
  module.exports = WebSocket;
  function initAsClient(websocket, address, protocols, options) {
    const opts2 = {
      allowSynchronousEvents: true,
      autoPong: true,
      closeTimeout: CLOSE_TIMEOUT,
      protocolVersion: protocolVersions[1],
      maxBufferedChunks: 256 * 1024,
      maxFragments: 16 * 1024,
      maxPayload: 100 * 1024 * 1024,
      maxPendingAutoPongs: 60,
      skipUTF8Validation: false,
      perMessageDeflate: true,
      followRedirects: false,
      maxRedirects: 10,
      ...options,
      socketPath: undefined,
      hostname: undefined,
      protocol: undefined,
      protocols: undefined,
      timeout: undefined,
      method: "GET",
      host: undefined,
      path: undefined,
      port: undefined
    };
    if (!protocolVersions.includes(opts2.protocolVersion)) {
      throw new RangeError(`Unsupported protocol version: ${opts2.protocolVersion} ` + `(supported versions: ${protocolVersions.join(", ")})`);
    }
    let parsedUrl;
    if (address instanceof URL2) {
      parsedUrl = address;
    } else {
      try {
        parsedUrl = new URL2(address);
      } catch {
        throw new SyntaxError(`Invalid URL: ${address}`);
      }
    }
    if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
      parsedUrl = new URL2(parsedUrl);
      parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
    }
    websocket._url = parsedUrl.href;
    const isSecure = parsedUrl.protocol === "wss:";
    const isIpcUrl = parsedUrl.protocol === "ws+unix:";
    let invalidUrlMessage;
    if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
      invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", ` + '"http:", "https:", or "ws+unix:"';
    } else if (isIpcUrl && !parsedUrl.pathname) {
      invalidUrlMessage = "The URL's pathname is empty";
    } else if (parsedUrl.hash) {
      invalidUrlMessage = "The URL contains a fragment identifier";
    }
    if (invalidUrlMessage) {
      const err = new SyntaxError(invalidUrlMessage);
      if (websocket._redirects === 0) {
        throw err;
      } else {
        emitErrorAndClose(websocket, err);
        return;
      }
    }
    const defaultPort = isSecure ? 443 : 80;
    const key = randomBytes(16).toString("base64");
    const request3 = isSecure ? https.request : http.request;
    const protocolSet = new Set;
    let perMessageDeflate;
    opts2.createConnection = opts2.createConnection || (isSecure ? tlsConnect : netConnect);
    opts2.defaultPort = opts2.defaultPort || defaultPort;
    opts2.port = parsedUrl.port || defaultPort;
    opts2.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
    opts2.headers = {
      ...opts2.headers,
      "Sec-WebSocket-Version": opts2.protocolVersion,
      "Sec-WebSocket-Key": key,
      Connection: "Upgrade",
      Upgrade: "websocket"
    };
    opts2.path = parsedUrl.pathname + parsedUrl.search;
    opts2.timeout = opts2.handshakeTimeout;
    if (opts2.perMessageDeflate) {
      perMessageDeflate = new PerMessageDeflate({
        ...opts2.perMessageDeflate,
        isServer: false,
        maxPayload: opts2.maxPayload
      });
      opts2.headers["Sec-WebSocket-Extensions"] = format({
        [PerMessageDeflate.extensionName]: perMessageDeflate.offer()
      });
    }
    if (protocols.length) {
      for (const protocol of protocols) {
        if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
          throw new SyntaxError("An invalid or duplicated subprotocol was specified");
        }
        protocolSet.add(protocol);
      }
      opts2.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
    }
    if (opts2.origin) {
      if (opts2.protocolVersion < 13) {
        opts2.headers["Sec-WebSocket-Origin"] = opts2.origin;
      } else {
        opts2.headers.Origin = opts2.origin;
      }
    }
    if (parsedUrl.username || parsedUrl.password) {
      const username = querystring.unescape(parsedUrl.username);
      const password = querystring.unescape(parsedUrl.password);
      opts2.auth = `${username}:${password}`;
    }
    if (isIpcUrl) {
      const i = opts2.path.indexOf(":");
      if (i === -1) {
        opts2.socketPath = opts2.path;
        opts2.path = "";
      } else {
        opts2.socketPath = opts2.path.slice(0, i);
        opts2.path = opts2.path.slice(i + 1);
      }
    }
    let req;
    if (opts2.followRedirects) {
      if (websocket._redirects === 0) {
        websocket._originalIpc = isIpcUrl;
        websocket._originalSecure = isSecure;
        websocket._originalHostOrSocketPath = isIpcUrl ? opts2.socketPath : parsedUrl.host;
        const headers = options && options.headers;
        options = { ...options, headers: {} };
        if (headers) {
          for (const [key, value] of Object.entries(headers)) {
            options.headers[key.toLowerCase()] = value;
          }
        }
      } else if (websocket.listenerCount("redirect") === 0) {
        const isSameHost = isIpcUrl ? websocket._originalIpc ? opts2.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
        if (!isSameHost || websocket._originalSecure && !isSecure) {
          delete opts2.headers.authorization;
          delete opts2.headers.cookie;
          if (!isSameHost)
            delete opts2.headers.host;
          opts2.auth = undefined;
        }
      }
      if (opts2.auth && !options.headers.authorization) {
        options.headers.authorization = "Basic " + Buffer.from(opts2.auth).toString("base64");
      }
      try {
        req = websocket._req = request3(opts2);
      } catch (err) {
        if (websocket._redirects === 0)
          throw err;
        emitErrorAndClose(websocket, err);
        return;
      }
      if (websocket._redirects) {
        websocket.emit("redirect", websocket.url, req);
      }
    } else {
      req = websocket._req = request3(opts2);
    }
    if (opts2.timeout) {
      req.on("timeout", () => {
        abortHandshake(websocket, req, "Opening handshake has timed out");
      });
    }
    req.on("error", (err) => {
      if (req === null || req[kAborted])
        return;
      req = websocket._req = null;
      emitErrorAndClose(websocket, err);
    });
    req.on("information", (info) => {
      if (req[kAborted])
        return;
      abortHandshake(websocket, req, `Unexpected server response: ${info.statusCode}`);
    });
    req.on("response", (res) => {
      if (req[kAborted])
        return;
      const location2 = res.headers.location;
      const statusCode = res.statusCode;
      if (location2 && opts2.followRedirects && statusCode >= 300 && statusCode < 400) {
        if (++websocket._redirects > opts2.maxRedirects) {
          abortHandshake(websocket, req, "Maximum redirects exceeded");
          return;
        }
        req.abort();
        let addr;
        try {
          addr = new URL2(location2, address);
        } catch (e) {
          const err = new SyntaxError(`Invalid URL: ${location2}`);
          emitErrorAndClose(websocket, err);
          return;
        }
        initAsClient(websocket, addr, protocols, options);
      } else if (!websocket.emit("unexpected-response", req, res)) {
        abortHandshake(websocket, req, `Unexpected server response: ${res.statusCode}`);
      }
    });
    req.on("upgrade", (res, socket, head) => {
      if (req[kAborted])
        return;
      websocket.emit("upgrade", res);
      if (websocket.readyState !== WebSocket.CONNECTING)
        return;
      req = websocket._req = null;
      const upgrade = res.headers.upgrade;
      if (upgrade === undefined || upgrade.toLowerCase() !== "websocket") {
        abortHandshake(websocket, socket, "Invalid Upgrade header");
        return;
      }
      const digest = createHash("sha1").update(key + GUID).digest("base64");
      if (res.headers["sec-websocket-accept"] !== digest) {
        abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
        return;
      }
      const serverProt = res.headers["sec-websocket-protocol"];
      let protError;
      if (serverProt !== undefined) {
        if (!protocolSet.size) {
          protError = "Server sent a subprotocol but none was requested";
        } else if (!protocolSet.has(serverProt)) {
          protError = "Server sent an invalid subprotocol";
        }
      } else if (protocolSet.size) {
        protError = "Server sent no subprotocol";
      }
      if (protError) {
        abortHandshake(websocket, socket, protError);
        return;
      }
      if (serverProt)
        websocket._protocol = serverProt;
      const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
      if (secWebSocketExtensions !== undefined) {
        if (!perMessageDeflate) {
          const message = "Server sent a Sec-WebSocket-Extensions header but no extension " + "was requested";
          abortHandshake(websocket, socket, message);
          return;
        }
        let extensions;
        try {
          extensions = parse(secWebSocketExtensions);
        } catch (err) {
          const message = "Invalid Sec-WebSocket-Extensions header";
          abortHandshake(websocket, socket, message);
          return;
        }
        const extensionNames = Object.keys(extensions);
        if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate.extensionName) {
          const message = "Server indicated an extension that was not requested";
          abortHandshake(websocket, socket, message);
          return;
        }
        try {
          perMessageDeflate.accept(extensions[PerMessageDeflate.extensionName]);
        } catch (err) {
          const message = "Invalid Sec-WebSocket-Extensions header";
          abortHandshake(websocket, socket, message);
          return;
        }
        websocket._extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
      }
      websocket.setSocket(socket, head, {
        allowSynchronousEvents: opts2.allowSynchronousEvents,
        generateMask: opts2.generateMask,
        maxBufferedChunks: opts2.maxBufferedChunks,
        maxFragments: opts2.maxFragments,
        maxPayload: opts2.maxPayload,
        skipUTF8Validation: opts2.skipUTF8Validation
      });
    });
    if (opts2.finishRequest) {
      opts2.finishRequest(req, websocket);
    } else {
      req.end();
    }
    return opts2;
  }
  function emitErrorAndClose(websocket, err) {
    websocket._readyState = WebSocket.CLOSING;
    websocket._errorEmitted = true;
    websocket.emit("error", err);
    websocket.emitClose();
  }
  function netConnect(options) {
    options.path = options.socketPath;
    return net.connect(options);
  }
  function tlsConnect(options) {
    options.path = undefined;
    if (!options.servername && options.servername !== "") {
      options.servername = net.isIP(options.host) ? "" : options.host;
    }
    return tls.connect(options);
  }
  function abortHandshake(websocket, stream, message) {
    websocket._readyState = WebSocket.CLOSING;
    const err = new Error(message);
    Error.captureStackTrace(err, abortHandshake);
    if (stream.setHeader) {
      stream[kAborted] = true;
      stream.abort();
      if (stream.socket && !stream.socket.destroyed) {
        stream.socket.destroy();
      }
      process.nextTick(emitErrorAndClose, websocket, err);
    } else {
      stream.destroy(err);
      stream.once("error", websocket.emit.bind(websocket, "error"));
      stream.once("close", websocket.emitClose.bind(websocket));
    }
  }
  function sendAfterClose(websocket, data, cb) {
    if (data) {
      const length = isBlob(data) ? data.size : toBuffer(data).length;
      if (websocket._socket)
        websocket._sender._bufferedBytes += length;
      else
        websocket._bufferedAmount += length;
    }
    if (cb) {
      const err = new Error(`WebSocket is not open: readyState ${websocket.readyState} ` + `(${readyStates[websocket.readyState]})`);
      process.nextTick(cb, err);
    }
  }
  function receiverOnConclude(code2, reason) {
    const websocket = this[kWebSocket];
    websocket._closeFrameReceived = true;
    websocket._closeCode = code2;
    if (reason.length === 0) {
      websocket._closeMessage = EMPTY_BUFFER;
    } else {
      websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
      websocket._closeMessage.set(reason);
    }
    if (websocket._socket[kWebSocket] === undefined)
      return;
    websocket._socket.removeListener("data", socketOnData);
    process.nextTick(resume, websocket._socket);
    if (code2 === 1005)
      websocket.close();
    else
      websocket.close(code2, reason);
  }
  function receiverOnDrain() {
    const websocket = this[kWebSocket];
    if (!websocket.isPaused)
      websocket._socket.resume();
  }
  function receiverOnError(err) {
    const websocket = this[kWebSocket];
    if (websocket._socket[kWebSocket] !== undefined) {
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      websocket.close(err[kStatusCode]);
    }
    if (!websocket._errorEmitted) {
      websocket._errorEmitted = true;
      websocket.emit("error", err);
    }
  }
  function receiverOnFinish() {
    this[kWebSocket].emitClose();
  }
  function receiverOnMessage(data, isBinary) {
    this[kWebSocket].emit("message", data, isBinary);
  }
  function receiverOnPing(data) {
    const websocket = this[kWebSocket];
    if (websocket._autoPong && websocket.readyState === WebSocket.OPEN) {
      if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
        websocket.terminate();
      } else {
        websocket._pendingAutoPongs++;
        websocket.pong(data, !this._isServer, websocket._autoPongComplete);
      }
    }
    websocket.emit("ping", data);
  }
  function autoPongComplete(websocket) {
    websocket._pendingAutoPongs--;
  }
  function receiverOnPong(data) {
    this[kWebSocket].emit("pong", data);
  }
  function resume(stream) {
    stream.resume();
  }
  function senderOnError(err) {
    const websocket = this[kWebSocket];
    if (websocket.readyState === WebSocket.CLOSED)
      return;
    if (websocket.readyState === WebSocket.OPEN) {
      websocket._readyState = WebSocket.CLOSING;
      setCloseTimer(websocket);
    }
    this._socket.end();
    if (!websocket._errorEmitted) {
      websocket._errorEmitted = true;
      websocket.emit("error", err);
    }
  }
  function setCloseTimer(websocket) {
    websocket._closeTimer = setTimeout(websocket._socket.destroy.bind(websocket._socket), websocket._closeTimeout);
  }
  function socketOnClose() {
    const websocket = this[kWebSocket];
    this.removeListener("close", socketOnClose);
    this.removeListener("data", socketOnData);
    this.removeListener("end", socketOnEnd);
    websocket._readyState = WebSocket.CLOSING;
    if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
      const chunk = this.read(this._readableState.length);
      websocket._receiver.write(chunk);
    }
    websocket._receiver.end();
    this[kWebSocket] = undefined;
    clearTimeout(websocket._closeTimer);
    if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
      websocket.emitClose();
    } else {
      websocket._receiver.on("error", receiverOnFinish);
      websocket._receiver.on("finish", receiverOnFinish);
    }
  }
  function socketOnData(chunk) {
    if (!this[kWebSocket]._receiver.write(chunk)) {
      this.pause();
    }
  }
  function socketOnEnd() {
    const websocket = this[kWebSocket];
    websocket._readyState = WebSocket.CLOSING;
    websocket._receiver.end();
    this.end();
  }
  function socketOnError() {
    const websocket = this[kWebSocket];
    this.removeListener("error", socketOnError);
    this.on("error", NOOP);
    if (websocket) {
      websocket._readyState = WebSocket.CLOSING;
      this.destroy();
    }
  }
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/stream.js
var require_stream = __commonJS(function(exports, module) {
  var WebSocket = require_websocket();
  var { Duplex } = __require("stream");
  function emitClose(stream) {
    stream.emit("close");
  }
  function duplexOnEnd() {
    if (!this.destroyed && this._writableState.finished) {
      this.destroy();
    }
  }
  function duplexOnError(err) {
    this.removeListener("error", duplexOnError);
    this.destroy();
    if (this.listenerCount("error") === 0) {
      this.emit("error", err);
    }
  }
  function createWebSocketStream(ws, options) {
    let terminateOnDestroy = true;
    const duplex = new Duplex({
      ...options,
      autoDestroy: false,
      emitClose: false,
      objectMode: false,
      writableObjectMode: false
    });
    ws.on("message", function message(msg, isBinary) {
      const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
      if (!duplex.push(data))
        ws.pause();
    });
    ws.once("error", function error(err) {
      if (duplex.destroyed)
        return;
      terminateOnDestroy = false;
      duplex.destroy(err);
    });
    ws.once("close", function close() {
      if (duplex.destroyed)
        return;
      duplex.push(null);
    });
    duplex._destroy = function(err, callback) {
      if (ws.readyState === ws.CLOSED) {
        callback(err);
        process.nextTick(emitClose, duplex);
        return;
      }
      let called = false;
      ws.once("error", function error(err) {
        called = true;
        callback(err);
      });
      ws.once("close", function close() {
        if (!called)
          callback(err);
        process.nextTick(emitClose, duplex);
      });
      if (terminateOnDestroy)
        ws.terminate();
    };
    duplex._final = function(callback) {
      if (ws.readyState === ws.CONNECTING) {
        ws.once("open", function open() {
          duplex._final(callback);
        });
        return;
      }
      if (ws._socket === null)
        return;
      if (ws._socket._writableState.finished) {
        callback();
        if (duplex._readableState.endEmitted)
          duplex.destroy();
      } else {
        ws._socket.once("finish", function finish() {
          callback();
        });
        ws.close();
      }
    };
    duplex._read = function() {
      if (ws.isPaused)
        ws.resume();
    };
    duplex._write = function(chunk, encoding, callback) {
      if (ws.readyState === ws.CONNECTING) {
        ws.once("open", function open() {
          duplex._write(chunk, encoding, callback);
        });
        return;
      }
      ws.send(chunk, callback);
    };
    duplex.on("end", duplexOnEnd);
    duplex.on("error", duplexOnError);
    return duplex;
  }
  module.exports = createWebSocketStream;
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS(function(exports, module) {
  var { tokenChars } = require_validation();
  function parse(header) {
    const protocols = new Set;
    let start = -1;
    let end = -1;
    let i = 0;
    for (i;i < header.length; i++) {
      const code2 = header.charCodeAt(i);
      if (end === -1 && tokenChars[code2] === 1) {
        if (start === -1)
          start = i;
      } else if (i !== 0 && (code2 === 32 || code2 === 9)) {
        if (end === -1 && start !== -1)
          end = i;
      } else if (code2 === 44) {
        if (start === -1) {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
        if (end === -1)
          end = i;
        const protocol = header.slice(start, end);
        if (protocols.has(protocol)) {
          throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
        }
        protocols.add(protocol);
        start = end = -1;
      } else {
        throw new SyntaxError(`Unexpected character at index ${i}`);
      }
    }
    if (start === -1 || end !== -1) {
      throw new SyntaxError("Unexpected end of input");
    }
    const protocol = header.slice(start, i);
    if (protocols.has(protocol)) {
      throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
    }
    protocols.add(protocol);
    return protocols;
  }
  module.exports = { parse };
});

// node_modules/.bun/ws@8.23.3/node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS(function(exports, module) {
  var EventEmitter = __require("events");
  var http = __require("http");
  var { Duplex } = __require("stream");
  var { createHash } = __require("crypto");
  var extension = require_extension();
  var PerMessageDeflate = require_permessage_deflate();
  var subprotocol = require_subprotocol();
  var WebSocket = require_websocket();
  var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
  var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
  var RUNNING = 0;
  var CLOSING = 1;
  var CLOSED = 2;

  class WebSocketServer extends EventEmitter {
    constructor(options, callback) {
      super();
      options = {
        allowSynchronousEvents: true,
        autoPong: true,
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: false,
        handleProtocols: null,
        clientTracking: true,
        closeTimeout: CLOSE_TIMEOUT,
        verifyClient: null,
        noServer: false,
        backlog: null,
        server: null,
        host: null,
        path: null,
        port: null,
        WebSocket,
        ...options
      };
      if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
        throw new TypeError('One and only one of the "port", "server", or "noServer" options ' + "must be specified");
      }
      if (options.port != null) {
        this._server = http.createServer((req, res) => {
          const body = http.STATUS_CODES[426];
          res.writeHead(426, {
            Connection: "Upgrade",
            "Content-Length": body.length,
            "Content-Type": "text/plain",
            Upgrade: "websocket"
          });
          res.end(body);
        });
        this._server.listen(options.port, options.host, options.backlog, callback);
      } else if (options.server) {
        this._server = options.server;
      }
      if (this._server) {
        const emitConnection = this.emit.bind(this, "connection");
        this._removeListeners = addListeners(this._server, {
          listening: this.emit.bind(this, "listening"),
          error: this.emit.bind(this, "error"),
          upgrade: (req, socket, head) => {
            this.handleUpgrade(req, socket, head, emitConnection);
          }
        });
      }
      if (options.perMessageDeflate === true)
        options.perMessageDeflate = {};
      if (options.clientTracking) {
        this.clients = new Set;
        this._shouldEmitClose = false;
      }
      this.options = options;
      this._state = RUNNING;
    }
    address() {
      if (this.options.noServer) {
        throw new Error('The server is operating in "noServer" mode');
      }
      if (!this._server)
        return null;
      return this._server.address();
    }
    close(cb) {
      if (this._state === CLOSED) {
        if (cb) {
          this.once("close", () => {
            cb(new Error("The server is not running"));
          });
        }
        process.nextTick(emitClose, this);
        return;
      }
      if (cb)
        this.once("close", cb);
      if (this._state === CLOSING)
        return;
      this._state = CLOSING;
      if (this.options.noServer || this.options.server) {
        if (this._server) {
          this._removeListeners();
          this._removeListeners = this._server = null;
        }
        if (this.clients) {
          if (!this.clients.size) {
            process.nextTick(emitClose, this);
          } else {
            this._shouldEmitClose = true;
          }
        } else {
          process.nextTick(emitClose, this);
        }
      } else {
        const server = this._server;
        this._removeListeners();
        this._removeListeners = this._server = null;
        server.close(() => {
          emitClose(this);
        });
      }
    }
    shouldHandle(req) {
      if (this.options.path) {
        const index = req.url.indexOf("?");
        const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
        if (pathname !== this.options.path)
          return false;
      }
      return true;
    }
    handleUpgrade(req, socket, head, cb) {
      socket.on("error", socketOnError);
      const key = req.headers["sec-websocket-key"];
      const upgrade = req.headers.upgrade;
      const version = req.headers["sec-websocket-version"];
      if (req.method !== "GET") {
        const message = "Invalid HTTP method";
        abortHandshakeOrEmitwsClientError(this, req, socket, 405, message, {
          Allow: "GET"
        });
        return;
      }
      if (upgrade === undefined || upgrade.toLowerCase() !== "websocket") {
        const message = "Invalid Upgrade header";
        abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
        return;
      }
      if (key === undefined || !keyRegex.test(key)) {
        const message = "Missing or invalid Sec-WebSocket-Key header";
        abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
        return;
      }
      if (version !== "13" && version !== "8") {
        const message = "Missing or invalid Sec-WebSocket-Version header";
        abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
          "Sec-WebSocket-Version": "13, 8"
        });
        return;
      }
      if (!this.shouldHandle(req)) {
        abortHandshake(socket, 400);
        return;
      }
      const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
      let protocols = new Set;
      if (secWebSocketProtocol !== undefined) {
        try {
          protocols = subprotocol.parse(secWebSocketProtocol);
        } catch (err) {
          const message = "Invalid Sec-WebSocket-Protocol header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
      }
      const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
      const extensions = {};
      if (this.options.perMessageDeflate && secWebSocketExtensions !== undefined) {
        const perMessageDeflate = new PerMessageDeflate({
          ...this.options.perMessageDeflate,
          isServer: true,
          maxPayload: this.options.maxPayload
        });
        try {
          const offers = extension.parse(secWebSocketExtensions);
          if (offers[PerMessageDeflate.extensionName]) {
            perMessageDeflate.accept(offers[PerMessageDeflate.extensionName]);
            extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
          }
        } catch (err) {
          const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
      }
      if (this.options.verifyClient) {
        const info = {
          origin: req.headers[`${version === "8" ? "sec-websocket-origin" : "origin"}`],
          secure: !!(req.socket.authorized || req.socket.encrypted),
          req
        };
        if (this.options.verifyClient.length === 2) {
          this.options.verifyClient(info, (verified, code2, message, headers) => {
            if (!verified) {
              return abortHandshake(socket, code2 || 401, message, headers);
            }
            this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
          });
          return;
        }
        if (!this.options.verifyClient(info))
          return abortHandshake(socket, 401);
      }
      this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
    }
    completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
      if (!socket.readable || !socket.writable)
        return socket.destroy();
      if (socket[kWebSocket]) {
        throw new Error("server.handleUpgrade() was called more than once with the same " + "socket, possibly due to a misconfiguration");
      }
      if (this._state > RUNNING)
        return abortHandshake(socket, 503);
      const digest = createHash("sha1").update(key + GUID).digest("base64");
      const headers = [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${digest}`
      ];
      const ws = new this.options.WebSocket(null, undefined, this.options);
      if (protocols.size) {
        const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
        if (protocol) {
          headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
          ws._protocol = protocol;
        }
      }
      if (extensions[PerMessageDeflate.extensionName]) {
        const params = extensions[PerMessageDeflate.extensionName].params;
        const value = extension.format({
          [PerMessageDeflate.extensionName]: [params]
        });
        headers.push(`Sec-WebSocket-Extensions: ${value}`);
        ws._extensions = extensions;
      }
      this.emit("headers", headers, req);
      socket.write(headers.concat(`\r
`).join(`\r
`));
      socket.removeListener("error", socketOnError);
      ws.setSocket(socket, head, {
        allowSynchronousEvents: this.options.allowSynchronousEvents,
        maxBufferedChunks: this.options.maxBufferedChunks,
        maxFragments: this.options.maxFragments,
        maxPayload: this.options.maxPayload,
        skipUTF8Validation: this.options.skipUTF8Validation
      });
      if (this.clients) {
        this.clients.add(ws);
        ws.on("close", () => {
          this.clients.delete(ws);
          if (this._shouldEmitClose && !this.clients.size) {
            process.nextTick(emitClose, this);
          }
        });
      }
      cb(ws, req);
    }
  }
  module.exports = WebSocketServer;
  function addListeners(server, map) {
    for (const event of Object.keys(map))
      server.on(event, map[event]);
    return function removeListeners() {
      for (const event of Object.keys(map)) {
        server.removeListener(event, map[event]);
      }
    };
  }
  function emitClose(server) {
    server._state = CLOSED;
    server.emit("close");
  }
  function socketOnError() {
    this.destroy();
  }
  function abortHandshake(socket, code2, message, headers) {
    message = message || http.STATUS_CODES[code2];
    headers = {
      Connection: "close",
      "Content-Type": "text/html",
      "Content-Length": Buffer.byteLength(message),
      ...headers
    };
    socket.once("finish", socket.destroy);
    socket.end(`HTTP/1.1 ${code2} ${http.STATUS_CODES[code2]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join(`\r
`) + `\r
\r
` + message);
  }
  function abortHandshakeOrEmitwsClientError(server, req, socket, code2, message, headers) {
    if (server.listenerCount("wsClientError")) {
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
      server.emit("wsClientError", err, socket, req);
    } else {
      abortHandshake(socket, code2, message, headers);
    }
  }
});

// packages/protocol/src/index.ts
var PROTOCOL_VERSION = 1, ErrorCodes, BrowserError;
var init_src = __esm(() => {
  ErrorCodes = {
    STALE_REF: "STALE_REF",
    TAB_CLOSED: "TAB_CLOSED",
    NOT_FOUND: "NOT_FOUND",
    AMBIGUOUS: "AMBIGUOUS",
    ASSERT_FAILED: "ASSERT_FAILED",
    TIMEOUT: "TIMEOUT",
    PAUSED: "PAUSED",
    NEEDS_CONFIRMATION: "NEEDS_CONFIRMATION",
    BLOCKED_BY_POLICY: "BLOCKED_BY_POLICY",
    NEEDS_HUMAN: "NEEDS_HUMAN",
    KERNEL_MISSING: "KERNEL_MISSING",
    CANCELLED: "CANCELLED",
    BAD_PARAMS: "BAD_PARAMS",
    INTERNAL: "INTERNAL"
  };
  BrowserError = class BrowserError extends Error {
    code;
    data;
    constructor(code2, message, data) {
      super(message);
      this.name = "BrowserError";
      this.code = code2;
      this.data = data;
    }
    toJSON() {
      return { code: this.code, message: this.message, ...this.data ? { data: this.data } : {} };
    }
  };
});

// packages/daemon/src/util/paths.ts
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
function findRoot() {
  if (process.env.AIB_ROOT)
    return resolve(process.env.AIB_ROOT);
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0;i < 8; i++) {
    try {
      if (existsSync(join(dir, ".browsers")))
        return dir;
      const pj = join(dir, "package.json");
      if (existsSync(pj)) {
        const j = JSON.parse(readFileSync(pj, "utf8"));
        if (j.name === "dsh-ai-browser-workspace")
          return dir;
      }
    } catch {}
    const up = dirname(dir);
    if (up === dir)
      break;
    dir = up;
  }
  return;
}
function dshDataDir() {
  const dshHome = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || ".", ".dsh");
  return join(dshHome, "ai-browser");
}
function browsersDir() {
  if (process.env.AIB_BROWSERS_PATH)
    return resolve(process.env.AIB_BROWSERS_PATH);
  const cands = [
    join(PROJECT_ROOT, ".browsers"),
    join(dshDataDir(), "browsers"),
    join(dshDataDir(), ".browsers")
  ];
  for (const c2 of cands)
    if (existsSync(c2))
      return resolve(c2);
  return resolve(cands[0]);
}
function paths() {
  const data = resolve(process.env.AIB_HOME || join(PROJECT_ROOT, ".data"));
  return {
    root: PROJECT_ROOT,
    browsers: browsersDir(),
    data,
    profiles: join(data, "profiles"),
    shots: join(data, "shots"),
    downloads: join(data, "downloads"),
    traces: join(data, "traces"),
    sessions: join(data, "sessions"),
    exports: join(data, "exports"),
    reports: join(data, "reports")
  };
}
function ensureDir(dir) {
  if (!existsSync(dir))
    mkdirSync(dir, { recursive: true });
  return dir;
}
var DAEMON_DIR, PROJECT_ROOT;
var init_paths = __esm(() => {
  DAEMON_DIR = dirname(fileURLToPath(import.meta.url));
  PROJECT_ROOT = findRoot() ?? dshDataDir();
});

// packages/daemon/src/model/inject.ts
var INJECT_FN, LOCATE_FN, FIND_BY_INDEX_FN, CLEANUP_FN;
var init_inject = __esm(() => {
  INJECT_FN = String.raw`(gen, stamp) => {
  const MAX = 4000;
  const INTERACTIVE_ROLES = new Set(['button','link','textbox','searchbox','combobox','listbox','option','checkbox','radio','switch','slider','spinbutton','menuitem','menuitemcheckbox','menuitemradio','tab','treeitem','gridcell']);
  const INTERACTIVE_TAGS = new Set(['A','BUTTON','INPUT','SELECT','TEXTAREA','SUMMARY','OPTION']);
  const TEXT_TAGS = new Set(['P','H1','H2','H3','H4','H5','H6','LI','DT','DD','BLOCKQUOTE','PRE','CODE','CAPTION','FIGCAPTION','TD','TH','TR','ARTICLE','SECTION','NAV','MAIN','ASIDE','HEADER','FOOTER','FORM','TABLE','UL','OL','DL']);
  const LANDMARKS = new Set(['main','navigation','banner','contentinfo','complementary','search','form','region','dialog','alertdialog']);
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','META','LINK','HEAD']);

  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    // 1px 追踪像素
    if (r.width <= 1 && r.height <= 1) return false;
    return true;
  };

  const accName = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim().slice(0, 200);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.labels && el.labels.length) {
      const t = [...el.labels].map(l => (l.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.tagName === 'INPUT' && ['button','submit','reset'].includes(el.type)) return (el.value || '').slice(0, 200);
    const tag = el.tagName;
    if (tag === 'A' || tag === 'BUTTON' || tag === 'SUMMARY') {
      const t = (el.innerText || '').trim();
      if (t) return t.split('\n')[0].slice(0, 200);
      const img = el.querySelector && el.querySelector('img[alt]');
      if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
      const tit = el.getAttribute('title');
      if (tit) return tit.trim().slice(0, 200);
      return '';
    }
    const ph = el.getAttribute('placeholder');
    const tit = el.getAttribute('title');
    if (el.children.length === 0) {
      const t = (el.innerText || el.textContent || '').trim();
      if (t && t.length <= 200) return t;
    }
    if (ph) return ph;
    if (tit) return tit.trim().slice(0, 200);
    const img = el.querySelector && el.querySelector('img[alt]');
    if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
    const t = (el.innerText || '').trim();
    return t ? t.split('\n')[0].slice(0, 200) : '';
  };

  const roleOf = (el) => {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit.trim().toLowerCase();
    const tag = el.tagName;
    if (tag === 'A' && el.hasAttribute('href')) return 'link';
    if (tag === 'BUTTON') return 'button';
    if (tag === 'INPUT') {
      const t = (el.type || 'text').toLowerCase();
      if (t === 'checkbox') return 'checkbox';
      if (t === 'radio') return 'radio';
      if (t === 'submit' || t === 'button' || t === 'reset' || t === 'image') return 'button';
      if (t === 'range') return 'slider';
      if (t === 'number') return 'spinbutton';
      if (t === 'search') return 'searchbox';
      if (t === 'hidden') return 'hidden';
      return 'textbox';
    }
    if (tag === 'TEXTAREA') return 'textbox';
    if (tag === 'SELECT') return el.multiple ? 'listbox' : 'combobox';
    if (tag === 'OPTION') return 'option';
    if (/^H[1-6]$/.test(tag)) return 'heading';
    if (tag === 'IMG') return 'image';
    if (tag === 'NAV') return 'navigation';
    if (tag === 'MAIN') return 'main';
    if (tag === 'HEADER') return 'banner';
    if (tag === 'FOOTER') return 'contentinfo';
    if (tag === 'ASIDE') return 'complementary';
    if (tag === 'FORM') return 'form';
    if (tag === 'TABLE') return 'table';
    if (tag === 'TR') return 'row';
    if (tag === 'TD' || tag === 'TH') return 'cell';
    if (tag === 'DIALOG') return 'dialog';
    if (tag === 'SUMMARY') return 'button';
    if (tag === 'IFRAME') return 'iframe';
    if (tag === 'P') return 'paragraph';
    if (tag === 'LI') return 'listitem';
    if (tag === 'BLOCKQUOTE') return 'blockquote';
    if (tag === 'PRE' || tag === 'CODE') return 'code';
    if (tag === 'FIGCAPTION' || tag === 'CAPTION') return 'caption';
    if (tag === 'UL' || tag === 'OL') return 'list';
    if (tag === 'DL') return 'list';
    if (tag === 'DT') return 'term';
    if (tag === 'DD') return 'definition';
    if (['SPAN','STRONG','B','EM','I','SMALL','MARK','TIME','ABBR','CITE','Q','SUB','SUP','KBD','SAMP','VAR','U','S','INS','DEL','BDI','BDO'].includes(tag)) return 'text';
    return 'generic';
  };

  const out = [];
  const visit = (root, owner) => {
    // 深度优先、文档顺序
    const children = [];
    if (root.shadowRoot && root.shadowRoot.children) {
      for (const c of root.shadowRoot.children) children.push(c);
    } else if (root.children) {
      for (const c of root.children) children.push(c);
    }
    for (const el of children) {
      if (out.length >= MAX) return;
      if (SKIP.has(el.tagName)) continue;
      let myOwner = owner;
      const tag = el.tagName;
      let role = roleOf(el);
      // 未显式标注 role 的容器（div/section/main…）不当作有意义的独立节点：其文本由子节点表达，
      // 否则整段正文会被重复多次、撑爆 token。显式 role="region|dialog|alert|form|navigation" 等保留。
      const explicitRole = el.getAttribute('role');
      const INLINE_TEXT_TAGS = ['SPAN','STRONG','B','EM','I','SMALL','MARK','LABEL','TIME','ABBR','CITE','Q','SUB','SUP','KBD','SAMP','VAR','U','S','INS','DEL','BDI','BDO'];
      const opaque = !explicitRole && ['DIV','SECTION','ARTICLE','HEADER','FOOTER','ASIDE','MAIN','NAV','UL','OL','DL','TABLE','TBODY','TR'].includes(tag);
      const tabindex = el.getAttribute('tabindex');
      const contentEditable = el.getAttribute('contenteditable') === '' || el.getAttribute('contenteditable') === 'true';
      const interactive = INTERACTIVE_TAGS.has(tag) || INTERACTIVE_ROLES.has(role) || (tabindex !== null && tabindex !== '-1') ||
        el.hasAttribute('onclick') || contentEditable || (el.tagName === 'LABEL' && el.htmlFor) ||
        ['dialog','alertdialog'].includes(role);
      const isText = (TEXT_TAGS.has(tag) || role === 'heading' || role === 'text') && !interactive;
      const isLandmark = (LANDMARKS.has(role) && !opaque) || role === 'heading' || role === 'image' || role === 'table' || role === 'row' || role === 'cell';
      if (visible(el)) {
        const r = el.getBoundingClientRect();
        const extra = {};
        if (tag === 'A') {
          extra.href = el.getAttribute('href') || '';
          if (el.getAttribute('target')) extra.target = el.getAttribute('target');
        }
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          const t = (el.type || tag.toLowerCase()).toLowerCase();
          extra.inputType = t;
          if (t === 'password') extra.value = '••••'; else extra.value = (el.value || '').slice(0, 200);
          if (el.getAttribute('placeholder')) extra.placeholder = el.getAttribute('placeholder');
          if (el.required) extra.required = true;
          if (el.disabled) extra.disabled = true;
          if (el.readOnly) extra.readonly = true;
          if (t === 'checkbox' || t === 'radio') extra.checked = !!el.checked;
          if (tag === 'SELECT') extra.options = [...el.options].slice(0, 40).map(o => ({ value: o.value, label: (o.label || o.textContent || '').trim(), selected: o.selected }));
        }
        if (tag === 'BUTTON' || tag === 'SUMMARY') { if (el.disabled) extra.disabled = true; }
        if (el.getAttribute('aria-expanded')) extra.expanded = el.getAttribute('aria-expanded');
        if (el.getAttribute('aria-selected')) extra.selected = el.getAttribute('aria-selected');
        if (el.getAttribute('aria-haspopup')) extra.haspopup = el.getAttribute('aria-haspopup');
        if (el.getAttribute('aria-checked')) extra.checked = el.getAttribute('aria-checked') === 'true';
        if (tag === 'IFRAME') extra.src = el.getAttribute('src') || '';
        if (tag === 'IMG') extra.alt = el.getAttribute('alt') || '';
        const text = isText ? (el.innerText || '').trim() : '';
        const meaningful = interactive || isText || isLandmark || role === 'dialog' || role === 'alertdialog' || (tag === 'TD' || tag === 'TH');
        if (meaningful && !opaque) {
          const idx = out.length;
          const d = { i: idx, tag, role, name: accName(el), interactive, isText, landmark: isLandmark && !interactive,
            rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
            owner: owner === undefined ? -1 : owner,
            extra };
          if (contentEditable) d.extra.contentEditable = true;
          if (contentEditable) d.extra.value = (el.innerText || el.textContent || '').trim().replace(/s+/g, ' ').slice(0, 200);
          if (isText) d.text = text;
          // 容器的 name 不应等于其整段正文（避免与文本块重复、过长）
          if (!interactive && d.name.length > 80) d.name = d.name.slice(0, 80) + "…";
          if (/^H[1-6]$/.test(tag)) d.headingLevel = Number(tag[1]);
          if (tag === 'IMG') d.text = extra.alt || '';
          if (tag === 'DIALOG' || role === 'dialog') d.open = el.hasAttribute('open');
          out.push(d);
          // stamp=false：只读采集（diff / find），不能覆盖快照写入的代际号。
          if (stamp !== false) { el.__aib = idx; el.__aibg = gen; }
          myOwner = idx;
        }
      }
      visit(el, myOwner);
    }
  };
  visit(document.documentElement, -1);
  return out;
}`;
  LOCATE_FN = String.raw`(loc, gen) => {
  const INTERACTIVE_ROLES = new Set(['button','link','textbox','searchbox','combobox','listbox','option','checkbox','radio','switch','slider','spinbutton','menuitem','menuitemcheckbox','menuitemradio','tab','treeitem','gridcell']);
  const accName = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim().slice(0, 200);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.labels && el.labels.length) {
      const t = [...el.labels].map(l => (l.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.tagName === 'INPUT' && ['button','submit','reset'].includes(el.type)) return (el.value || '').slice(0, 200);
    const tag = el.tagName;
    if (tag === 'A' || tag === 'BUTTON' || tag === 'SUMMARY') {
      const t = (el.innerText || '').trim();
      if (t) return t.split('\n')[0].slice(0, 200);
      const img = el.querySelector && el.querySelector('img[alt]');
      if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
      const tit = el.getAttribute('title');
      if (tit) return tit.trim().slice(0, 200);
      return '';
    }
    const ph = el.getAttribute('placeholder');
    const tit = el.getAttribute('title');
    if (el.children.length === 0) {
      const t = (el.innerText || el.textContent || '').trim();
      if (t && t.length <= 200) return t;
    }
    if (ph) return ph;
    if (tit) return tit.trim().slice(0, 200);
    const img = el.querySelector && el.querySelector('img[alt]');
    if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
    const t = (el.innerText || '').trim();
    return t ? t.split('\n')[0].slice(0, 200) : '';
  };
  const roleOf = (el) => {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit.trim().toLowerCase();
    const tag = el.tagName;
    if (tag === 'A' && el.hasAttribute('href')) return 'link';
    if (tag === 'BUTTON') return 'button';
    if (tag === 'INPUT') {
      const t = (el.type || 'text').toLowerCase();
      if (t === 'checkbox') return 'checkbox';
      if (t === 'radio') return 'radio';
      if (t === 'submit' || t === 'button' || t === 'reset' || t === 'image') return 'button';
      if (t === 'range') return 'slider';
      if (t === 'number') return 'spinbutton';
      if (t === 'search') return 'searchbox';
      if (t === 'hidden') return 'hidden';
      return 'textbox';
    }
    if (tag === 'TEXTAREA') return 'textbox';
    if (tag === 'SELECT') return el.multiple ? 'listbox' : 'combobox';
    if (tag === 'OPTION') return 'option';
    if (/^H[1-6]$/.test(tag)) return 'heading';
    if (tag === 'IMG') return 'image';
    if (tag === 'NAV') return 'navigation';
    if (tag === 'MAIN') return 'main';
    if (tag === 'HEADER') return 'banner';
    if (tag === 'FOOTER') return 'contentinfo';
    if (tag === 'ASIDE') return 'complementary';
    if (tag === 'FORM') return 'form';
    if (tag === 'TABLE') return 'table';
    if (tag === 'TR') return 'row';
    if (tag === 'TD' || tag === 'TH') return 'cell';
    if (tag === 'DIALOG') return 'dialog';
    if (tag === 'SUMMARY') return 'button';
    if (tag === 'IFRAME') return 'iframe';
    if (tag === 'P') return 'paragraph';
    if (tag === 'LI') return 'listitem';
    if (tag === 'BLOCKQUOTE') return 'blockquote';
    if (tag === 'PRE' || tag === 'CODE') return 'code';
    if (tag === 'FIGCAPTION' || tag === 'CAPTION') return 'caption';
    if (tag === 'UL' || tag === 'OL') return 'list';
    if (tag === 'DL') return 'list';
    if (tag === 'DT') return 'term';
    if (tag === 'DD') return 'definition';
    if (['SPAN','STRONG','B','EM','I','SMALL','MARK','TIME','ABBR','CITE','Q','SUB','SUP','KBD','SAMP','VAR','U','S','INS','DEL','BDI','BDO'].includes(tag)) return 'text';
    return 'generic';
  };
  // —— 定位器（target）：动作时现算，不写 expando、不改快照代际号 ——
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  const normL = (s) => norm(s).toLowerCase()
  const labelOf = (el) => {
    let t = ''
    if (el.labels && el.labels.length) t = [...el.labels].map(l => (l.innerText || l.textContent || '')).join(' ')
    if (!t) {
      const lb = el.getAttribute && el.getAttribute('aria-labelledby')
      if (lb) t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' ')
    }
    if (!t && el.getAttribute) t = el.getAttribute('aria-label') || ''
    return norm(t).replace(/[:：]\s*$/, '')
  }
  const matchText = (pat, actual) => {
    if (pat === undefined || pat === null || pat === '') return true
    const p = String(pat)
    const a = norm(actual)
    const re = p.match(/^\/(.+)\/([a-z]*)$/)
    if (re) { try { return new RegExp(re[1], re[2].includes('i') ? re[2] : re[2] + 'i').test(a) } catch { return false } }
    if (p.length > 2 && p.startsWith('=') && p.endsWith('=')) return a.toLowerCase() === p.slice(1, -1).trim().toLowerCase()
    if (p.length > 1 && p.startsWith('=')) return a.toLowerCase() === p.slice(1).trim().toLowerCase()
    return a.toLowerCase().includes(p.toLowerCase())
  }
  const tagTestId = (el) => el.getAttribute ? (el.getAttribute('data-testid') || el.getAttribute('data-test-id') || el.getAttribute('data-cy') || el.getAttribute('data-qa') || '') : ''
  const desc = (el) => {
    const r = el.getBoundingClientRect()
    return { role: roleOf(el), name: accName(el), tag: String(el.tagName || '').toLowerCase(), rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, stale: el.__aibg !== gen }
  }
  if (loc.selector) {
    let els = []
    try { els = Array.from(document.querySelectorAll(loc.selector)) } catch (e) { return { errors: 'BAD_SELECTOR' } }
    els = els.filter(isVisible)
    const n = loc.nth === undefined || loc.nth === null ? els.length : 1
    if (els.length === 0) return { matches: [] }
    if (loc.nth !== undefined && loc.nth !== null) {
      const el = els[Number(loc.nth)]
      if (!el) return { matches: els.slice(0, 8).map(desc) }
    } else if (els.length > 1) return { matches: els.slice(0, 8).map(desc) }
    for (const el of els) {
      if (loc.role && roleOf(el) !== String(loc.role).toLowerCase()) continue
      if (loc.name && !matchText(loc.name, accName(el))) continue
      if (loc.label && !matchText(loc.label, labelOf(el))) continue
      if (loc.text && !matchText(loc.text, el.innerText || el.textContent || '')) continue
      if (loc.placeholder && !matchText(loc.placeholder, el.getAttribute('placeholder') || '')) continue
      if (loc.testid && tagTestId(el) !== String(loc.testid)) continue
      if (loc.nth === undefined || loc.nth === null) return { el }
      return { el }
    }
    return { matches: els.slice(0, 8).map(desc) }
  }
  const all = []
  const visit = (root) => {
    if (!root || all.length >= 6000) return
    if (root.nodeType === 1) {
      const tag = root.tagName
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE' || tag === 'HEAD') return
      all.push(root)
    }
    const kids = root.shadowRoot && root.shadowRoot.children ? root.shadowRoot.children : root.children
    if (kids) for (const c of kids) visit(c)
  }
  visit(document.documentElement)
  const hits = []
  for (const el of all) {
    if (loc.role && roleOf(el) !== String(loc.role).toLowerCase()) continue
    if (loc.testid && tagTestId(el) !== String(loc.testid)) continue
    if (loc.placeholder && !matchText(loc.placeholder, el.getAttribute('placeholder') || '')) continue
    if (loc.label && !matchText(loc.label, labelOf(el))) continue
    if (loc.name && !matchText(loc.name, accName(el))) continue
    if (loc.text) {
      const own = (el.innerText || el.textContent || '').trim()
      if (!own || !matchText(loc.text, own)) continue
      // 取最内层：若子元素也命中 text 则跳过本元素
      let inner = false
      for (const c of Array.from(el.children || [])) {
        const ct = (c.innerText || c.textContent || '').trim()
        if (ct && matchText(loc.text, ct)) { inner = true; break }
      }
      if (inner) continue
    }
    if (!isVisible(el)) continue
    hits.push(el)
  }
  if (hits.length === 0) return { matches: [] }
  if (hits.length === 1) return { el: hits[0] }
  if (loc.nth !== undefined && loc.nth !== null) {
    const el = hits[Number(loc.nth)]
    return el ? { el } : { matches: hits.slice(0, 8).map(desc) }
  }
  return { matches: hits.slice(0, 8).map(desc), total: hits.length }
}`;
  FIND_BY_INDEX_FN = String.raw`(idx, gen) => {
  const visit = (root) => {
    if (root.__aib === idx && (gen === undefined || root.__aibg === gen)) return root;
    const kids = root.shadowRoot && root.shadowRoot.children ? root.shadowRoot.children : root.children;
    if (kids) for (const c of kids) { const r = visit(c); if (r) return r; }
    return null;
  };
  return visit(document.documentElement);
}`;
  CLEANUP_FN = String.raw`() => {
  const visit = (root) => { if (root.__aib !== undefined) delete root.__aib;
    const kids = root.shadowRoot && root.shadowRoot.children ? root.shadowRoot.children : root.children;
    if (kids) for (const c of kids) visit(c); };
  visit(document.documentElement); return true;
}`;
});

// packages/daemon/src/model/oopif.ts
function frameKey(f) {
  let id = f[FID];
  if (!id) {
    id = `oo${++fidCounter}`;
    try {
      f[FID] = id;
    } catch {}
  }
  return id;
}
function framePathOf(f) {
  try {
    const parts = [];
    let cur = f;
    const main = f.page().mainFrame();
    while (cur && cur !== main) {
      parts.unshift(cur.name() || "iframe");
      cur = cur.parentFrame();
    }
    return parts.join(" > ");
  } catch {
    return "iframe";
  }
}
async function collectOopifElements(f, gen, stamp = true) {
  try {
    const src = INJECT_FN.trim();
    const value = await f.evaluate((arg) => {
      try {
        const fn = (0, eval)("(" + arg.code + ")");
        return fn(arg.g, arg.s);
      } catch {
        return null;
      }
    }, { code: src, g: gen, s: stamp !== false }).catch(() => null);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
async function oopifElementHandle(f, idx, gen) {
  try {
    const handle = await f.evaluateHandle((a) => {
      const all = document.querySelectorAll("*");
      for (const el of all) {
        const anyEl = el;
        if (anyEl.__aib === a.idx && anyEl.__aibg === a.gen)
          return el;
      }
      return null;
    }, { idx, gen });
    const el = handle.asElement();
    if (!el) {
      try {
        await handle.dispose();
      } catch {}
      return;
    }
    return el;
  } catch {
    return;
  }
}
async function oopifPagePoint(h) {
  try {
    const box = await h.handle.boundingBox();
    if (!box)
      return;
    let off = { x: 0, y: 0 };
    let cur = h.frame;
    while (cur) {
      let fe;
      try {
        fe = await cur.frameElement();
      } catch {
        fe = null;
      }
      if (!fe)
        break;
      const b = await fe.boundingBox().catch(() => null);
      if (!b)
        break;
      off.x += b.x;
      off.y += b.y;
      const pf = cur.parentFrame();
      if (!pf || pf === cur.page().mainFrame())
        break;
      cur = pf;
    }
    return { x: off.x + box.x + box.width / 2, y: off.y + box.y + box.height / 2 };
  } catch {
    return;
  }
}
var fidCounter = 0, FID;
var init_oopif = __esm(() => {
  init_inject();
  FID = Symbol.for("aib.fid");
});

// packages/daemon/src/model/snapshot.ts
function nextGen() {
  return ++genCounter;
}
function nextSid() {
  sidCounter = (sidCounter + 1) % 1e6;
  return `s${Date.now().toString(36)}${sidCounter.toString(36)}`;
}
async function getFrames(cdp) {
  const { frameTree } = await cdp.send("Page.getFrameTree");
  const out = [];
  const walk = (node, depth, parentId) => {
    const f = node.frame;
    out.push({ frameId: f.id, url: f.url || "", name: f.name || undefined, parentId, depth });
    for (const child of node.childFrames ?? [])
      walk(child, depth + 1, f.id);
  };
  walk(frameTree, 0);
  return out;
}
async function collectFrameElements(cdp, frameId, gen = 0, stamp = true) {
  let worldId;
  try {
    const res = await cdp.send("Page.createIsolatedWorld", {
      frameId,
      worldName: WORLD_NAME,
      grantUniveralAccess: false
    });
    worldId = res.executionContextId;
  } catch {
    return;
  }
  try {
    const res = await cdp.send("Runtime.evaluate", {
      expression: `(${INJECT_FN})(${gen}, ${stamp !== false})`,
      contextId: worldId,
      returnByValue: true,
      awaitPromise: false
    });
    if (res.exceptionDetails)
      return { elements: [], worldId };
    const value = res.result?.value;
    return { elements: Array.isArray(value) ? value : [], worldId };
  } catch {
    return { elements: [], worldId };
  }
}
function truncateAtBoundary(text, budget) {
  const total = Buffer.byteLength(text, "utf8");
  if (total <= budget)
    return { text, truncated: false, bytes: total };
  const buf = Buffer.from(text, "utf8");
  let end = Math.max(1, Math.min(budget, buf.length));
  const nl = buf.lastIndexOf(10, end);
  if (nl > end >> 1)
    end = nl;
  while (end > 0 && (buf[end] & 192) === 128)
    end--;
  const out = buf.subarray(0, end).toString("utf8");
  return { text: out, truncated: true, bytes: Buffer.byteLength(out, "utf8") };
}
function renderElement(e, ref, headingLevel) {
  const parts = [ref, e.role];
  if (headingLevel)
    parts[1] = `heading${headingLevel}`;
  const name = e.name ? JSON.stringify(e.name) : '""';
  parts.push(name);
  const ex = e.extra || {};
  if (ex.href)
    parts.push(`→ ${shortHref(ex.href)}`);
  if (ex.inputType && e.role === "textbox" && ex.inputType !== "text")
    parts.push(`(${ex.inputType})`);
  if (e.role === "textbox" || e.role === "searchbox" || e.role === "combobox" && e.tag !== "SELECT") {
    if (ex.placeholder)
      parts.push(`placeholder=${JSON.stringify(ex.placeholder)}`);
    if (ex.value !== undefined && ex.value !== "")
      parts.push(`value=${JSON.stringify(String(ex.value).slice(0, 40))}`);
  }
  if (ex.required)
    parts.push("required");
  if (ex.disabled)
    parts.push("disabled");
  if (ex.readonly)
    parts.push("readonly");
  if (ex.checked !== undefined)
    parts.push(ex.checked ? "checked" : "unchecked");
  if (ex.expanded)
    parts.push(`expanded=${ex.expanded}`);
  if (ex.selected)
    parts.push(`selected=${ex.selected}`);
  if (ex.target === "_blank")
    parts.push("[new]");
  if (ex.options)
    parts.push(`options=[${ex.options.map((o) => JSON.stringify(o.label)).join(", ").slice(0, 200)}]`);
  return parts.join(" ");
}
function shortHref(href) {
  if (href.startsWith("http://") || href.startsWith("https://")) {
    try {
      const u = new URL(href);
      const path = u.pathname + u.search + u.hash;
      return (u.hostname + (path === "/" ? "" : path)).slice(0, 100);
    } catch {}
  }
  return href.slice(0, 100);
}
function buildModel(elements, opts2) {
  const refs = new Map;
  const byKey = new Map;
  const list = [];
  let n = 0;
  for (const e of elements) {
    const interactive = e.interactive || isInteractiveRole(e.role);
    const keepForOutline = interactive || e.role === "heading" || e.landmark || e.role === "dialog" || e.role === "alertdialog";
    const keepForFull = keepForOutline || e.isText;
    const keep = opts2.detail === "outline" ? keepForOutline : keepForFull;
    if (!keep)
      continue;
    if (e.isText && !e.interactive && !(e.text && e.text.trim()))
      continue;
    n++;
    const ref = `@e${n}`;
    const key = elementKey(e);
    const entry = { ref, idx: e.i, role: e.role, name: e.name, frameId: e.frameId, framePath: e.framePath, key, rect: e.rect, ...e.frameKey ? { frameKey: e.frameKey } : {} };
    refs.set(ref, entry);
    list.push(entry);
    const arr = byKey.get(key) ?? [];
    arr.push(entry);
    byKey.set(key, arr);
  }
  let visible = list;
  if (opts2.within) {
    const w = refs.get(opts2.within);
    if (!w)
      throw new BrowserError(ErrorCodes.STALE_REF, `当前快照里没有 ${opts2.within}；请先调用 browser_snapshot 重新观察`);
    const ownerOf = new Map;
    for (const e of elements)
      if (e.frameId === w.frameId && (e.frameKey ?? "") === (w.frameKey ?? ""))
        ownerOf.set(e.i, e.owner);
    const inSubtree = (idx) => {
      let cur = ownerOf.get(idx);
      const seen = new Set;
      while (cur !== undefined && cur >= 0 && !seen.has(cur)) {
        if (cur === w.idx)
          return true;
        seen.add(cur);
        cur = ownerOf.get(cur);
      }
      return false;
    };
    const hasOwnerInfo = ownerOf.size > 0 && [...ownerOf.values()].some((v) => v !== undefined);
    if (hasOwnerInfo) {
      visible = list.filter((r) => r.frameId === w.frameId && (r.frameKey ?? "") === (w.frameKey ?? "") && (r.idx === w.idx || inSubtree(r.idx)));
    } else {
      visible = list.filter((r) => r.frameId === w.frameId && (r.frameKey ?? "") === (w.frameKey ?? "") && r.idx >= w.idx && r.idx <= w.idx + 60);
    }
  }
  const byKey2 = new Map;
  for (const e of elements)
    byKey2.set(`${e.frameId}\x00${e.frameKey ?? ""}\x00${e.i}`, e);
  const FOLD_KEEP = 20;
  const FOLD_ROLES = new Set(["link", "listitem", "option", "row", "menuitem"]);
  let folded = 0;
  const lines = [];
  const lineOf = (x) => " " + renderEntry(x, byKey2.get(`${x.frameId}\x00${x.frameKey ?? ""}\x00${x.idx}`), opts2.detail);
  let vi = 0;
  while (vi < visible.length) {
    const r = visible[vi];
    let vj = vi + 1;
    if (FOLD_ROLES.has(r.role)) {
      while (vj < visible.length && visible[vj].frameId === r.frameId && visible[vj].role === r.role)
        vj++;
    }
    const runLen = vj - vi;
    if (runLen > FOLD_KEEP + 5) {
      for (let k = vi;k < vi + FOLD_KEEP; k++)
        lines.push(lineOf(visible[k]));
      const hidden = runLen - FOLD_KEEP - 1;
      folded += hidden;
      lines.push(` …（折叠 ${hidden} 条同类「${r.role}」；最后一条 ${visible[vj - 1].ref}）`);
      lines.push(lineOf(visible[vj - 1]));
    } else {
      for (let k = vi;k < vj; k++)
        lines.push(lineOf(visible[k]));
    }
    vi = vj;
  }
  let startLine = 0;
  if (opts2.cursor) {
    const n = Number(Buffer.from(opts2.cursor, "base64").toString("utf8"));
    if (Number.isFinite(n) && n >= 0)
      startLine = Math.min(n, lines.length);
  }
  const restLines = lines.slice(startLine);
  let delta;
  const deltaWanted = opts2.delta === true;
  const prevLines = opts2.previous?.lines;
  if (deltaWanted && opts2.previous && Array.isArray(prevLines) && opts2.previous.url === opts2.__url && opts2.previous.detail === opts2.detail && !opts2.within && !opts2.cursor && startLine === 0) {
    const prevArr = prevLines;
    const curArr = lines;
    let pfx = 0;
    while (pfx < prevArr.length && pfx < curArr.length && prevArr[pfx] === curArr[pfx])
      pfx++;
    let sfx = 0;
    while (sfx < prevArr.length - pfx && sfx < curArr.length - pfx && prevArr[prevArr.length - 1 - sfx] === curArr[curArr.length - 1 - sfx])
      sfx++;
    const removed = prevArr.slice(pfx, prevArr.length - sfx);
    const added = curArr.slice(pfx, curArr.length - sfx);
    if (!removed.length && !added.length) {
      delta = { kind: "unchanged" };
    } else {
      const changes = [];
      const n = Math.max(removed.length, added.length);
      for (let i = 0;i < n; i++) {
        if (i < removed.length && i < added.length && removed[i] !== added[i])
          changes.push({ op: "replace", line: added[i], old: removed[i] });
        else if (i < removed.length)
          changes.push({ op: "remove", line: removed[i], old: removed[i] });
        else
          changes.push({ op: "add", line: added[i], old: "" });
      }
      delta = { kind: "delta", changes, removed, added };
    }
  }
  const full = restLines.join(`
`);
  const { text, truncated, bytes } = delta && delta.kind !== "full" ? renderDeltaText(delta, lines, opts2.budget) : truncateAtBoundary(full, opts2.budget);
  let cursor;
  if (truncated && !(delta && delta.kind !== "full")) {
    const kept = text.split(`
`).length;
    cursor = Buffer.from(String(startLine + kept), "utf8").toString("base64");
  }
  return { refs, byKey, list, text, truncated, bytes, cursor, startLine, totalLines: lines.length, elementCount: visible.length, folded, lines, delta };
}
function renderDeltaText(delta, allLines, budget) {
  if (delta.kind === "unchanged") {
    const t = "（与上次快照相同，无变化）";
    return { text: t, truncated: false, bytes: Buffer.byteLength(t, "utf8") };
  }
  const out = [`（delta：仅列出与上次快照的差异；共 ${allLines.length} 行，当前完整快照可用 browser_snapshot 重新获取）`];
  for (const c2 of delta.changes) {
    if (c2.op === "add")
      out.push(`+ ${c2.line}`);
    else if (c2.op === "remove")
      out.push(`- ${c2.line}`);
    else
      out.push(`~ ${c2.line}`);
  }
  const full = out.join(`
`);
  const r = truncateAtBoundary(full, budget);
  return { text: r.text, truncated: r.truncated, bytes: r.bytes };
}
function renderEntry(r, e, detail) {
  if (!e)
    return `${r.ref} ${r.role} ${JSON.stringify(r.name)}`;
  const line = renderElement(e, r.ref, e.headingLevel);
  if (detail !== "outline" && e.isText && e.text) {
    const t = e.text.replace(/\s+/g, " ").trim().slice(0, 300);
    return `${line} ｜ ${t}`;
  }
  return line;
}
function isInteractiveRole(role) {
  return [
    "button",
    "link",
    "textbox",
    "searchbox",
    "combobox",
    "listbox",
    "option",
    "checkbox",
    "radio",
    "switch",
    "slider",
    "spinbutton",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "tab",
    "treeitem",
    "gridcell",
    "dialog",
    "alertdialog",
    "summary"
  ].includes(role);
}
function elementKey(e) {
  const href = e.extra?.href ? `|${e.extra.href}` : "";
  return `${e.role}|${e.name}${href}`;
}
async function buildStatusLine(page, extra = {}) {
  let url = "";
  let title = "";
  try {
    url = page.url();
    title = await page.title();
  } catch {}
  let scroll = "";
  try {
    scroll = await page.evaluate("[Math.round(scrollY), Math.round(document.documentElement.scrollHeight)]").then((v) => `${v[0]}/${v[1]}`);
  } catch {}
  let vp = "";
  try {
    vp = await page.evaluate("[innerWidth, innerHeight]").then((v) => `${v[0]}×${v[1]}`);
  } catch {}
  let focus = "";
  try {
    focus = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement)
        return "";
      const name = (el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || el.innerText || el.id || "").trim().replace(/s+/g, " ").slice(0, 40);
      return `${el.tagName.toLowerCase()}${name ? " " + JSON.stringify(name) : ""}`;
    }).then((v) => String(v ?? ""));
  } catch {}
  let ready = "";
  try {
    ready = await page.evaluate(() => document.readyState).then((v) => String(v ?? ""));
  } catch {}
  const bits = [url, title ? JSON.stringify(title) : "", `视口 ${vp}`, `滚动 ${scroll}`];
  if (focus)
    bits.push(`焦点 ${focus}`);
  if (ready && ready !== "complete")
    bits.push(`加载中(${ready})`);
  if (extra.tabs !== undefined)
    bits.push(`标签 ${extra.tabs}`);
  if (extra.paused)
    bits.push("已暂停");
  try {
    const hint = await page.evaluate(detectHumanHint).then((v) => String(v ?? "")).catch(() => "");
    if (hint)
      bits.push(`needs_human:${hint}（可 browser_handoff 请用户接管）`);
  } catch {}
  return bits.filter(Boolean).join(" · ");
}
function detectHumanHint() {
  try {
    const has = (sel) => !!document.querySelector(sel);
    if (document.querySelector('input[type="password"]:not([disabled])'))
      return "密码框";
    for (const f of Array.from(document.querySelectorAll("iframe"))) {
      const s2 = (f.getAttribute("src") || "") + " " + (f.getAttribute("title") || "");
      if (/captcha|recaptcha|hcaptcha|turnstile|challenge|验证/i.test(s2))
        return "验证组件";
    }
    if (has('input[autocomplete="one-time-code"], input[name*="otp" i], input[name*="captcha" i], input[name*="verify" i], input[name*="vcode" i], input[id*="captcha" i]'))
      return "验证码输入框";
    if (has('[class*="captcha" i], [id*="captcha" i], [class*="verify-slider" i], [class*="geetest" i], [class*="nc_wrapper" i], [class*="slide-verify" i]'))
      return "验证码/滑块";
    if (has('[class*="turnstile" i], [class*="cf-challenge" i], [class*="challenge-form" i]'))
      return "人机验证";
    const t = (document.body && document.body.innerText ? document.body.innerText : "").slice(0, 20000);
    if (/(人机验证|安全验证|滑块验证|请完成验证|输入验证码|短信验证码|扫码登录|二维码已过期|拖动滑块|Verify you are human|Complete the CAPTCHA|I'm not a robot|安全验证|验证你的身份)/i.test(t))
      return "验证提示文案";
  } catch {}
  return "";
}
function frameDepth(f) {
  try {
    let d = 0, cur = f;
    const main = f.page().mainFrame();
    while (cur && cur !== main) {
      d++;
      cur = cur.parentFrame();
    }
    return d;
  } catch {
    return 1;
  }
}
async function collectPageModel(ctx, opts2 = {}) {
  const frames = await getFrames(ctx.cdp);
  const elements = [];
  const isolatedWorlds = new Map;
  const main = frames.find((f) => f.depth === 0) ?? frames[0];
  const mainOrigin = (() => {
    try {
      return new URL(main?.url || "").origin;
    } catch {
      return "";
    }
  })();
  const isCrossOriginFrame = (u) => {
    try {
      const o = new URL(u).origin;
      return !!mainOrigin && !!o && o !== mainOrigin;
    } catch {
      return false;
    }
  };
  for (const f of frames.slice(0, opts2.maxFrames ?? 20)) {
    if (f.url.startsWith("about:") && f.depth > 0)
      continue;
    if (f.depth > 0 && isCrossOriginFrame(f.url))
      continue;
    const res = await collectFrameElements(ctx.cdp, f.frameId, opts2.gen ?? 0, opts2.stamp !== false);
    if (!res)
      continue;
    isolatedWorlds.set(f.frameId, res.worldId);
    const framePath = f.frameId === main?.frameId ? "" : f.frameId;
    for (const el of res.elements) {
      elements.push({ ...el, frameId: f.frameId, framePath });
    }
  }
  try {
    const treeKeys = new Set(frames.map((fr) => (fr.url || "") + "|" + (fr.name ?? "") + "|" + fr.depth));
    const seen = new Set;
    for (const f of ctx.page.frames()) {
      if (f === ctx.page.mainFrame())
        continue;
      const url = String(f.url() || "");
      if (url.startsWith("about:blank"))
        continue;
      const name = String(f.name() || "");
      if (!isCrossOriginFrame(url) && treeKeys.has(url + "|" + name + "|" + frameDepth(f)))
        continue;
      const key = frameKey(f);
      if (seen.has(key))
        continue;
      const els = await collectOopifElements(f, opts2.gen ?? 0, opts2.stamp !== false);
      if (!els.length)
        continue;
      seen.add(key);
      const fpath = framePathOf(f);
      for (const el of els) {
        elements.push({ ...el, frameId: `oo:${key}`, framePath: `[iframe ${fpath}]`, frameKey: key });
      }
    }
  } catch {}
  return { elements, frames, isolatedWorlds };
}
function buildOptsWithDelta(ctx, detail) {
  const o = { detail, within: ctx.within, budget: ctx.budget ?? DEFAULT_BUDGET, previous: ctx.previous, cursor: ctx.cursor };
  if (ctx.delta === true && ctx.previous) {
    let curUrl = "";
    try {
      curUrl = ctx.page.url();
    } catch {}
    o.delta = true;
    o.__url = curUrl;
  }
  return o;
}
async function takeSnapshotWithElements(ctx) {
  const detail = ctx.detail ?? "outline";
  const sid = nextSid();
  const gen = ctx.cursor ? ctx.previous?.gen ?? nextGen() : nextGen();
  const { elements, frames, isolatedWorlds } = await collectPageModel({ ...ctx, sid, detail }, { gen });
  const built = buildModel(elements, buildOptsWithDelta(ctx, detail));
  let url = "";
  try {
    url = ctx.page.url();
  } catch {}
  let title = "";
  try {
    title = await ctx.page.title();
  } catch {}
  const status = await buildStatusLine(ctx.page);
  const snap = {
    gen,
    sid,
    tab: ctx.tab,
    url,
    title,
    detail,
    createdAt: Date.now(),
    refs: built.refs,
    byKey: built.byKey,
    isolatedWorlds,
    frames,
    text: built.text,
    truncated: built.truncated,
    cursor: built.cursor,
    elementCount: built.elementCount,
    bytes: built.bytes ?? Buffer.byteLength(built.text, "utf8"),
    folded: built.folded,
    status,
    lines: built.lines,
    delta: built.delta
  };
  return { snap, elements };
}
var WORLD_NAME = "dsh-aib", DEFAULT_BUDGET = 8192, sidCounter = 0, genCounter = 0;
var init_snapshot = __esm(() => {
  init_src();
  init_inject();
  init_oopif();
});

// packages/daemon/src/act/steps.ts
function describeLocator(loc) {
  const bits = [];
  for (const k of ["role", "name", "label", "text", "placeholder", "testid", "selector"]) {
    if (loc[k] !== undefined && loc[k] !== "")
      bits.push(`${k}=${JSON.stringify(loc[k])}`);
  }
  if (loc.nth !== undefined)
    bits.push(`nth=${loc.nth}`);
  return bits.join(" ") || "(空定位器)";
}
function locatorOf(step) {
  const t = step?.target;
  return t && typeof t === "object" ? t : undefined;
}
function refText(step) {
  if (step?.ref)
    return String(step.ref);
  const loc = locatorOf(step);
  return loc ? `target(${describeLocator(loc)})` : String(step?.key ?? "");
}
function refOfMatched(tab2, m) {
  const snap = tab2.snapshot;
  if (!snap)
    return;
  const hits = [...snap.refs.values()].filter((e) => e.role === m.role && e.name === m.name);
  return hits.length === 1 ? hits[0].ref : undefined;
}
async function describeObject(tab2, objectId) {
  try {
    const r = await tab2.cdp.send("Runtime.callFunctionOn", {
      objectId,
      functionDeclaration: `function(){
        const el = this;
        const tag = String(el.tagName || '').toLowerCase();
        const exp = el.getAttribute && el.getAttribute('role');
        const t = tag === 'input' ? (el.type || 'text').toLowerCase() : '';
        let role = exp ? exp.trim().toLowerCase() : tag === 'a' && el.hasAttribute('href') ? 'link' : tag === 'button' ? 'button' : tag === 'select' ? (el.multiple ? 'listbox' : 'combobox') : tag === 'textarea' ? 'textbox' : tag === 'input' ? (t === 'checkbox' ? 'checkbox' : t === 'radio' ? 'radio' : ['submit','button','reset','image'].includes(t) ? 'button' : 'textbox') : roleGuess(tag);
        const name = (el.getAttribute('aria-label') || (el.labels && el.labels.length ? [...el.labels].map(l => (l.innerText || '').trim()).join(' ') : '') || (el.tagName === 'INPUT' && ['button','submit','reset'].includes(el.type) ? el.value : '') || ((tag === 'a' || tag === 'button') ? ((el.innerText || '').trim().split('\\n')[0]) : '') || el.getAttribute('placeholder') || (el.innerText || '').trim().split('\\n')[0] || '').trim().replace(/\\s+/g, ' ').slice(0, 200);
        const a = el.closest ? el.closest('a') : null;
        const f = el.closest ? el.closest('form') : null;
        return { role, name, tag, href: a ? (a.href || '') : '', download: !!(a && a.hasAttribute('download')) || !!el.hasAttribute('download'), inPasswordForm: !!(f && f.querySelector('input[type=password]')), disabled: !!el.disabled };
      }`,
      returnByValue: true
    });
    return r?.result?.value ?? { role: "", name: "", tag: "" };
  } catch {
    return { role: "", name: "", tag: "" };
  }
}
async function locateInWorld(tab2, frameId, loc) {
  const worldId = await ensureWorld(tab2, frameId);
  const res = await tab2.cdp.send("Runtime.callFunctionOn", {
    functionDeclaration: LOCATE_DECL,
    executionContextId: worldId,
    arguments: [{ value: loc }, { value: tab2.snapshot?.gen ?? -1 }],
    returnByValue: false
  });
  if (res?.exceptionDetails)
    return { errors: "EVAL", message: String(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? "") };
  if (res?.result?.objectId) {
    const wrapId = res.result.objectId;
    const elId = await (async () => {
      try {
        const r2 = await tab2.cdp.send("Runtime.callFunctionOn", {
          objectId: wrapId,
          functionDeclaration: `function(){ return (this && typeof this === 'object' && !this.nodeType && this.el && this.el.nodeType === 1) ? this.el : null }`,
          returnByValue: false
        });
        return r2?.result?.objectId;
      } catch {
        return;
      }
    })();
    if (elId)
      return { el: elId, worldId, frameId };
    const val = await tab2.cdp.send("Runtime.callFunctionOn", {
      objectId: wrapId,
      functionDeclaration: `function(){ const o = this || {}; return { matches: Array.isArray(o.matches) ? o.matches : [], total: typeof o.total === 'number' ? o.total : undefined, errors: o.errors } }`,
      returnByValue: true
    }).catch(() => null);
    return val?.result?.value ?? { matches: [] };
  }
  if (res?.result?.value && typeof res.result.value === "object")
    return res.result.value;
  return { matches: [] };
}
async function locatedToTarget(tab2, frameId, loc) {
  const r = await locateInWorld(tab2, frameId, loc);
  if (r.errors === "BAD_SELECTOR")
    return { found: false, matches: [], badSelector: true };
  if (r.el) {
    const info = await describeObject(tab2, r.el);
    return { found: true, target: { kind: "direct", objectId: r.el, worldId: r.worldId, frameId, matched: { role: info.role, name: info.name, tag: info.tag } } };
  }
  return { found: false, matches: Array.isArray(r.matches) ? r.matches : [], ...typeof r.total === "number" ? { total: r.total } : {}, ...r.errors ? { errors: r.errors } : {} };
}
async function countLocator(tab2, loc) {
  if (!loc || typeof loc !== "object")
    return 0;
  const frameId = (await tab2.cdp.send("Page.getFrameTree")).frameTree.frame.id;
  const r = await locateInWorld(tab2, frameId, loc).catch(() => null);
  if (!r)
    return 0;
  if (r.el)
    return 1;
  if (typeof r.total === "number")
    return r.total;
  return Array.isArray(r.matches) ? r.matches.length : 0;
}
async function locateInOopif(tab2, loc) {
  for (const fr of tab2.page.frames()) {
    if (fr === tab2.page.mainFrame())
      continue;
    const key = frameKey(fr);
    if (!key)
      continue;
    try {
      const frames = [];
      if (loc.testid)
        frames.push({ ln: fr.getByTestId(loc.testid), desc: (m) => m });
      if (loc.selector)
        frames.push({ ln: fr.locator(loc.selector), desc: (m) => m });
      if (loc.role)
        frames.push({ ln: fr.getByRole(loc.role, loc.name ? { name: loc.name } : undefined), desc: (m) => m });
      if (loc.label)
        frames.push({ ln: fr.getByLabel(loc.label), desc: (m) => m });
      if (loc.placeholder)
        frames.push({ ln: fr.getByPlaceholder(loc.placeholder), desc: (m) => m });
      if (loc.text)
        frames.push({ ln: fr.getByText(loc.text), desc: (m) => m });
      if (!frames.length)
        continue;
      for (const f of frames) {
        const n = await f.ln.count().catch(() => 0);
        if (!n)
          continue;
        if (n > 1 && (loc.nth === undefined || loc.nth === null)) {
          const arr = [];
          for (let i = 0;i < Math.min(n, 8); i++) {
            const item = f.ln.nth(i);
            const info = await item.evaluate((el) => ({ tag: String(el.tagName || "").toLowerCase(), role: el.getAttribute("role") || "", name: (el.getAttribute("aria-label") || el.innerText || el.value || "").trim().slice(0, 100) })).catch(() => ({ tag: "", role: "", name: "" }));
            arr.push({ ...info, frameKey: key });
          }
          return { found: false, matches: arr };
        }
        const item = loc.nth !== undefined && loc.nth !== null ? f.ln.nth(Number(loc.nth)) : f.ln.first();
        const h = await item.elementHandle({ timeout: 1500 }).catch(() => null);
        if (!h)
          continue;
        const info = await h.evaluate((el) => ({ tag: String(el.tagName || "").toLowerCase(), role: el.getAttribute("role") || (el.tagName === "BUTTON" ? "button" : el.tagName === "A" ? "link" : el.tagName === "INPUT" ? el.type === "checkbox" ? "checkbox" : el.type === "radio" ? "radio" : "textbox" : ""), name: (el.getAttribute("aria-label") || el.innerText || el.value || "").trim().slice(0, 200) })).catch(() => ({ tag: "", role: "", name: "" }));
        return { found: true, target: { kind: "oopif", oopif: { frame: fr, handle: h }, frameKey: key, matched: info } };
      }
    } catch {}
  }
  return { found: false, matches: [] };
}
async function resolveLocator(tab2, loc, timeoutMs2 = 1500) {
  if (!loc || typeof loc !== "object" || !Object.keys(loc).some((k) => k !== "nth" && loc[k] !== undefined && loc[k] !== "")) {
    throw new BrowserError(ErrorCodes.BAD_PARAMS, "target 为空：需要 role / name / label / text / placeholder / testid / selector 至少一个");
  }
  const deadline2 = Date.now() + Math.max(0, Math.min(Number(timeoutMs2) || 0, 15000));
  let lastMatches = [];
  let triedOopif = false;
  for (;; ) {
    const frameId = (await tab2.cdp.send("Page.getFrameTree")).frameTree.frame.id;
    const main = await locatedToTarget(tab2, frameId, loc);
    if (main.found) {
      const m = main.target.matched;
      return { ...main.target, matched: { ...m, ref: refOfMatched(tab2, m) } };
    }
    if (main.badSelector)
      throw new BrowserError(ErrorCodes.BAD_PARAMS, `target.selector 不是合法的 CSS 选择器：${loc.selector}`);
    if (main.matches.length === 1) {
      lastMatches = main.matches;
    } else if (main.matches.length > 1) {
      if (loc.nth === undefined || loc.nth === null) {
        throw new BrowserError(ErrorCodes.AMBIGUOUS, `定位器 ${describeLocator(loc)} 命中 ${main.matches.length} 个元素；请加 nth、更精确的 name，或先 browser_snapshot 用 ref`, { candidates: main.matches.slice(0, 5), locator: loc });
      }
      lastMatches = main.matches;
    } else if (!triedOopif) {
      triedOopif = true;
      const oo = await locateInOopif(tab2, loc);
      if (oo.found)
        return oo.target;
      if (oo.matches.length > 1 && (loc.nth === undefined || loc.nth === null)) {
        throw new BrowserError(ErrorCodes.AMBIGUOUS, `定位器 ${describeLocator(loc)} 在跨域 iframe 里命中 ${oo.matches.length} 个元素；请加 nth 或更精确的 name`, { candidates: oo.matches.slice(0, 5), locator: loc });
      }
      if (oo.matches.length)
        lastMatches = oo.matches;
    }
    if (Date.now() >= deadline2)
      break;
    await sleep(100);
  }
  if (lastMatches.length === 1) {
    const m = lastMatches[0];
    throw new BrowserError(ErrorCodes.NOT_FOUND, `定位器 ${describeLocator(loc)} 的 nth 越界（只有 1 个候选：${m.role} ${JSON.stringify(m.name)}）`, { candidates: lastMatches, locator: loc });
  }
  let candidates = lastMatches;
  if (!candidates.length && loc.role) {
    const frameId = (await tab2.cdp.send("Page.getFrameTree")).frameTree.frame.id;
    const r = await locateInWorld(tab2, frameId, { role: loc.role }).catch(() => null);
    if (r && Array.isArray(r.matches))
      candidates = r.matches;
  }
  throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${describeLocator(loc)}${candidates.length ? `（相似候选 ${candidates.length} 个，见 data.candidates）` : ""}`, candidates.length ? { candidates: candidates.slice(0, 5), locator: loc } : { locator: loc });
}
async function resolveTarget(tab2, step, opts2 = {}) {
  const hasRef = typeof step.ref === "string" && step.ref !== "";
  const loc = locatorOf(step);
  if (hasRef && loc)
    throw new BrowserError(ErrorCodes.BAD_PARAMS, "同一步不能同时给 ref 和 target：选一个（target 为语义定位器，ref 为当前快照的 @eN）");
  if (!hasRef && !loc) {
    if (step.type === "press" || step.type === "scroll" || step.type === "scrollTo" || step.type === "clickAt" || step.type === "moveTo" || step.type === "back" || step.type === "forward" || step.type === "reload")
      return { rebound: false, worldId: -1 };
    throw new BrowserError(ErrorCodes.BAD_PARAMS, `${step.type} 需要 ref（@eN）或 target（语义定位器）`);
  }
  if (loc) {
    const lt = await resolveLocator(tab2, loc, opts2.timeoutMs ?? 1500);
    if (lt.kind === "direct")
      return { rebound: false, worldId: lt.worldId, objectId: lt.objectId, frameId: lt.frameId, matched: lt.matched };
    return { rebound: false, worldId: -1, oopif: lt.oopif, matched: lt.matched };
  }
  const res = await resolveRef(tab2, step.ref);
  const ref = step.ref;
  if (res.oopif)
    return { entry: res.entry, rebound: res.rebound, worldId: -1, oopif: res.oopif, matched: { role: res.entry.role, name: res.entry.name, tag: "", ref } };
  return { entry: res.entry, rebound: res.rebound, worldId: res.worldId, matched: { role: res.entry.role, name: res.entry.name, tag: "", ref } };
}
async function objectIdFor(tab2, t) {
  if (t.objectId)
    return t.objectId;
  if (!t.entry)
    throw new BrowserError(ErrorCodes.NOT_FOUND, "无法定位元素（既没有 objectId 也没有 ref entry）");
  return getObjectId(tab2, t.entry, t.worldId);
}
async function elementStateByObjectId(tab2, objectId) {
  const r = await tab2.cdp.send("Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: `function(){ const r = this.getBoundingClientRect(); const cs = getComputedStyle(this);
      const vis = !(cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0);
      const c = (this.type === 'checkbox' || this.type === 'radio') ? !!this.checked : undefined;
      const v = (this.value !== undefined && this.value !== null && String(this.tagName).match(/INPUT|TEXTAREA|SELECT/)) ? String(this.value) : undefined;
      return { visible: vis, ...(c !== undefined ? { checked: c } : {}), ...(v !== undefined ? { value: v } : {}) }; }`,
    returnByValue: true
  });
  return r?.result?.value ?? { visible: false };
}
async function describeTargetForConfirm(tab2, t) {
  if (!t?.objectId)
    return;
  const d = await describeObject(tab2, t.objectId);
  return { name: d.name || t.matched?.name, href: d.href, download: d.download, inPasswordForm: d.inPasswordForm };
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function keyOf(e) {
  const href = e.extra?.href ? `|${e.extra.href}` : "";
  return `${e.role}|${e.name}${href}`;
}
async function ensureWorld(tab2, frameId) {
  const cached = tab2.snapshot?.isolatedWorlds.get(frameId);
  if (cached !== undefined)
    return cached;
  const res = await tab2.cdp.send("Page.createIsolatedWorld", { frameId, worldName: "dsh-aib", grantUniveralAccess: false });
  const id = res.executionContextId;
  if (tab2.snapshot)
    tab2.snapshot.isolatedWorlds.set(frameId, id);
  return id;
}
function oopifFrame(tab2, key) {
  if (!key)
    return;
  for (const f of tab2.page.frames()) {
    if (f === tab2.page.mainFrame())
      continue;
    if (frameKey(f) === key)
      return f;
  }
  return;
}
async function resolveOopifHandle(tab2, entry, gen) {
  const fr = oopifFrame(tab2, entry.frameKey);
  if (!fr)
    return;
  const h = await oopifElementHandle(fr, entry.idx, gen);
  if (!h)
    return;
  return { frame: fr, handle: h };
}
async function resolveRef(tab2, ref) {
  const snap = tab2.snapshot;
  if (!snap)
    throw new BrowserError(ErrorCodes.STALE_REF, "还没有快照；先调用 browser_snapshot 或 browser_open");
  let entry = snap.refs.get(ref);
  if (!entry) {
    throw new BrowserError(ErrorCodes.STALE_REF, `快照 ${snap.sid} 中没有 ${ref}；请重新调用 browser_snapshot`);
  }
  if (entry.frameKey) {
    const h = await resolveOopifHandle(tab2, entry, snap.gen);
    if (h)
      return { entry, rebound: false, worldId: -1, oopif: h };
    const fresh = await findUniqueByKey(tab2, entry.key, snap.gen);
    if (fresh?.frameKey) {
      const h2 = await resolveOopifHandle(tab2, fresh, snap.gen);
      if (h2)
        return { entry: fresh, rebound: true, worldId: -1, oopif: h2 };
    }
    throw new BrowserError(ErrorCodes.STALE_REF, `${ref} 已不在该跨域 iframe 页面上（页面已重渲染）；请重新调用 browser_snapshot`, { ref });
  }
  let worldId = await ensureWorld(tab2, entry.frameId);
  const exists = await objectIdOf(tab2, entry, worldId).then(Boolean).catch(() => false);
  if (!exists) {
    const fresh = await findUniqueByKey(tab2, entry.key, snap.gen);
    if (!fresh) {
      throw new BrowserError(ErrorCodes.STALE_REF, `${ref} 已不在页面上（页面已重渲染）；请重新调用 browser_snapshot`, { ref });
    }
    entry = fresh;
    worldId = await ensureWorld(tab2, entry.frameId);
    return { entry, rebound: true, worldId };
  }
  return { entry, rebound: false, worldId };
}
async function findUniqueByKey(tab2, key, gen) {
  const { elements, isolatedWorlds } = await collectPageModel({ page: tab2.page, cdp: tab2.cdp, tab: tab2.id, sid: "", detail: "outline" }, { gen });
  const hits = elements.filter((e) => keyOf(e) === key);
  if (hits.length !== 1)
    return;
  const e = hits[0];
  if (tab2.snapshot)
    for (const [fid, wid] of isolatedWorlds)
      tab2.snapshot.isolatedWorlds.set(fid, wid);
  return { ref: "@rebind", idx: e.i, role: e.role, name: e.name, frameId: e.frameId, framePath: e.framePath, key, ...e.frameKey ? { frameKey: e.frameKey } : {} };
}
async function objectIdOf(tab2, entry, worldId, gen) {
  const g = gen ?? tab2.snapshot?.gen ?? 0;
  const res = await tab2.cdp.send("Runtime.callFunctionOn", {
    functionDeclaration: FIND_DECL,
    executionContextId: worldId,
    arguments: [{ value: entry.idx }, { value: g }],
    returnByValue: false
  });
  return res?.result?.objectId;
}
async function getObjectId(tab2, entry, worldId) {
  const id = await objectIdOf(tab2, entry, worldId);
  if (!id)
    throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在页面里定位元素（${entry.role} ${entry.name}）；请重新 snapshot`);
  return id;
}
async function oopifPoint(o) {
  return oopifPagePoint(o);
}
async function oopifClickAct(o, opts2 = {}) {
  const btn = opts2.button === "right" ? "right" : opts2.button === "middle" ? "middle" : "left";
  try {
    await o.handle.scrollIntoViewIfNeeded({ timeout: 1500 });
  } catch {}
  if (opts2.clickCount === 2)
    await o.handle.dblclick({ button: btn, timeout: 5000 });
  else
    await o.handle.click({ button: btn, timeout: 5000 });
}
async function oopifFocusEditable(o) {
  return await o.handle.evaluate((el) => !!(el.isContentEditable || el.getAttribute("contenteditable") !== null));
}
async function hitTest(tab2, x, y, objectIdInWorld) {
  try {
    const r = await tab2.cdp.send("Runtime.callFunctionOn", {
      objectId: objectIdInWorld,
      functionDeclaration: `function(x, y){
        const top = document.elementFromPoint(x, y);
        if (!top) return { ok: false, top: '(页面外)' };
        if (top === this || this.contains(top) || top.contains(this)) return { ok: true };
        const d = (el) => { const t = (el.innerText || el.getAttribute('aria-label') || el.id || '').trim().replace(/s+/g, ' ').slice(0, 30); return el.tagName.toLowerCase() + (t ? ' "' + t + '"' : '') };
        return { ok: false, top: d(top) };
      }`,
      arguments: [{ value: x }, { value: y }],
      returnByValue: true
    });
    return r?.result?.value ?? { ok: true };
  } catch {
    return { ok: true };
  }
}
async function scrollIntoViewAndRect(tab2, entryOrObject, worldId) {
  const objectId = typeof entryOrObject === "string" ? entryOrObject : await getObjectId(tab2, entryOrObject, worldId);
  await tab2.cdp.send("Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: `function(){ const r = this.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) this.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); }`
  });
  await sleep(60);
  const res = await tab2.cdp.send("Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: `function(){ const r = this.getBoundingClientRect();
      return { x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height, disabled: !!this.disabled, visible: r.width > 0 && r.height > 0 }; }`,
    returnByValue: true
  });
  const v = res.result?.value;
  if (!v?.visible)
    throw new BrowserError(ErrorCodes.NOT_FOUND, "元素不可见或被隐藏；请重新 snapshot");
  return v;
}
async function clickAt(tab2, x, y, button = "left", clickCount = 1) {
  const buttons = button === "left" ? 1 : button === "right" ? 2 : 4;
  await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0 });
  await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button, buttons, clickCount });
  await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button, buttons: 0, clickCount });
}
async function pressKey(tab2, key, modifiers = 0) {
  const m = KEY_MAP[key] ?? { key, code: key, keyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0 };
  await tab2.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: m.key, code: m.code, windowsVirtualKeyCode: m.keyCode, nativeVirtualKeyCode: m.keyCode, text: key === "Enter" ? "\r" : undefined, modifiers });
  await tab2.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: m.key, code: m.code, windowsVirtualKeyCode: m.keyCode, nativeVirtualKeyCode: m.keyCode, modifiers });
}
async function fillObject(tab2, objectId, text, mode, delayMs) {
  const isEditable = await (async () => {
    const r = await tab2.cdp.send("Runtime.callFunctionOn", {
      objectId,
      functionDeclaration: `function(){ return !!(this.isContentEditable || (this.getAttribute && this.getAttribute('contenteditable') !== null)); }`,
      returnByValue: true
    });
    return !!r?.result?.value;
  })();
  if (mode === "fill") {
    if (isEditable) {
      await tab2.cdp.send("Runtime.callFunctionOn", {
        objectId,
        functionDeclaration: `function(){ this.focus(); const sel = getSelection(); const r = document.createRange(); r.selectNodeContents(this); sel.removeAllRanges(); sel.addRange(r); }`
      }).catch(() => {});
      await pressKey(tab2, "Backspace");
    } else {
      const selected = await tab2.cdp.send("Runtime.callFunctionOn", {
        objectId,
        functionDeclaration: `function(){ if (typeof this.select === 'function' && (this.tagName === 'INPUT' || this.tagName === 'TEXTAREA')) { this.select(); return true; } return false; }`,
        returnByValue: true
      });
      if (!selected?.result?.value) {
        await tab2.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2 });
        await tab2.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2 });
      }
      await pressKey(tab2, "Backspace");
    }
  }
  if (mode === "type" && delayMs && delayMs > 0) {
    for (const ch of Array.from(text)) {
      await tab2.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch, unmodifiedText: ch }).catch(() => {});
      await tab2.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch }).catch(() => {});
      await sleep(Math.max(1, Math.min(Number(delayMs) || 0, 2000)));
    }
  } else if (text)
    await tab2.cdp.send("Input.insertText", { text });
}
async function clickObject(tab2, objectId, label, button = "left") {
  const r = await scrollIntoViewAndRect(tab2, objectId, -1);
  if (r.disabled)
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态，无法点击`);
  let hit = await hitTest(tab2, r.x, r.y, objectId);
  let retried = false;
  if (!hit.ok) {
    await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: 'function(){ this.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }) }' }).catch(() => {});
    await sleep(80);
    const r2 = await scrollIntoViewAndRect(tab2, objectId, -1);
    hit = await hitTest(tab2, r2.x, r2.y, objectId);
    if (hit.ok) {
      await clickAt(tab2, r2.x, r2.y, button);
      return { retried: true };
    }
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 被遮挡：点击位置上方是 ${hit.top || "其他元素"}。可用 browser_snapshot(within) 查看遮挡层，或先关闭遮罩/弹层`, { obscured: true, ref: label, top: hit.top });
  }
  await clickAt(tab2, r.x, r.y, button);
  return { retried };
}
async function fillObjectByHandle(tab2, objectId, text, mode = "fill") {
  const r = await scrollIntoViewAndRect(tab2, objectId, -1);
  if (r.disabled)
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, "元素处于 disabled 状态");
  await clickAt(tab2, r.x, r.y);
  await sleep(20);
  await fillObject(tab2, objectId, text, mode);
}
async function checkObjectByHandle(tab2, objectId, want) {
  await tab2.cdp.send("Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: `function(want){ if (this.checked === want) return; this.click(); }`,
    arguments: [{ value: want }],
    returnByValue: true
  });
}
async function selectObjectByHandle(tab2, objectId, value) {
  const out = await tab2.cdp.send("Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: `function(val){
      const dbgInfo = () => ({ tag: String(this && this.tagName), ty: typeof this, isSel: !!(this && this.options) });
      if (!(this && String(this.tagName).toUpperCase() === 'SELECT')) return Object.assign({ ok: false, reason: 'not a select' }, dbgInfo());
      {
        const norm = (s) => String(s == null ? '' : s).replace(/\\s+/g, ' ').trim().toLowerCase();
        const opts = [...this.options];
        const v = norm(val);
        const want = String(val).trim();
        const opt = opts.find(o => o.value === want)
          || opts.find(o => norm(o.label || o.textContent || '') === v)
          || opts.find(o => norm(o.value) === v)
          || opts.find(o => norm(o.label || o.textContent || '').includes(v));
        if (!opt) return { ok: false, options: opts.slice(0, 30).map(o => ({ value: o.value, label: (o.label || o.textContent || '').trim() })) };
        this.value = opt.value;
        // 触发 React/Vue 受控组件：用原生 setter 赋值后再派发事件（直接 this.value= 在受控组件上会被忽略）
        try {
          const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(this, opt.value); else this.value = opt.value;
        } catch (e) { this.value = opt.value; }
        this.dispatchEvent(new Event('input', { bubbles: true }));
        this.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, value: this.value, label: (opt.label || opt.textContent || '').trim() };
      }
    }`,
    arguments: [{ value }],
    returnByValue: true
  });
  const v = out.result?.value;
  if (!v?.ok) {
    throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在下拉框选择 ${JSON.stringify(value)}；${v?.options ? "可选值 " + JSON.stringify(v.options) : v?.reason ?? ""}（可用 browser_forms({op:"list"}) 看字段选项）`);
  }
  return v.label;
}
async function performStep(ctx) {
  const { tab: tab2, step } = ctx;
  const t02 = Date.now();
  const locateMs = Math.max(0, Math.min(1500, ctx.timeoutMs - (Date.now() - t02)));
  const res = await resolveTarget(tab2, step, { timeoutMs: locateMs });
  const matched = res.matched;
  const rebound = res.rebound;
  const label = res.matched?.ref ?? (res.matched ? `target(${res.matched.role} ${JSON.stringify(res.matched.name)})` : refText(step));
  const withMatched = (r) => ({ ...r, ...matched ? { matched } : {} });
  switch (step.type) {
    case "click": {
      if (res.oopif) {
        const dis = await res.oopif.handle.evaluate((el) => !!el.disabled).catch(() => false);
        if (dis)
          throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态，无法点击`);
        await oopifClickAct(res.oopif, { button: step.button ?? "left" });
        return withMatched({ rebound });
      }
      const oid = await objectIdFor(tab2, res);
      const r = await clickObject(tab2, oid, label, step.button ?? "left");
      return withMatched({ rebound, ...r.retried ? { retried: true } : {} });
    }
    case "clickAt": {
      const x = Number(step.x), y = Number(step.y);
      if (!Number.isFinite(x) || !Number.isFinite(y))
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "clickAt 需要数值坐标 x/y");
      await clickAt(tab2, x, y, step.button ?? "left");
      return {};
    }
    case "moveTo": {
      const x = Number(step.x), y = Number(step.y);
      if (!Number.isFinite(x) || !Number.isFinite(y))
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "moveTo 需要数值坐标 x/y");
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0 });
      return {};
    }
    case "dblclick": {
      if (res.oopif) {
        await oopifClickAct(res.oopif, { clickCount: 2 });
        return withMatched({ rebound });
      }
      const oid = await objectIdFor(tab2, res);
      const r = await scrollIntoViewAndRect(tab2, oid, -1);
      if (r.disabled)
        throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态，无法双击`);
      await clickAt(tab2, r.x, r.y, "left", 1);
      await sleep(40);
      await clickAt(tab2, r.x, r.y, "left", 2);
      return withMatched({ rebound });
    }
    case "rightClick": {
      if (res.oopif) {
        await oopifClickAct(res.oopif, { button: "right" });
        return withMatched({ rebound });
      }
      const oid = await objectIdFor(tab2, res);
      const r = await scrollIntoViewAndRect(tab2, oid, -1);
      await clickAt(tab2, r.x, r.y, "right");
      return withMatched({ rebound });
    }
    case "scrollTo": {
      if (step.ref) {
        const sres = await resolveRef(tab2, step.ref);
        if (sres.oopif) {
          try {
            await sres.oopif.handle.scrollIntoViewIfNeeded({ timeout: 1500 });
          } catch {}
          return {};
        }
        await scrollIntoViewAndRect(tab2, sres.entry, sres.worldId);
        return {};
      }
      if (step.text) {
        const text = step.text;
        const ok2 = await tab2.page.evaluate((t) => {
          const all = document.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,span,a,div,td,th,article,section");
          for (const el of all) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && el.innerText && el.innerText.includes(t)) {
              el.scrollIntoView({ block: "center", behavior: "instant" });
              return true;
            }
          }
          return false;
        }, text).catch(() => false);
        if (!ok2)
          throw new BrowserError(ErrorCodes.NOT_FOUND, `页面上找不到包含 ${JSON.stringify(text)} 的可见元素`);
        return {};
      }
      const y = Number(step.y ?? 0), x = Number(step.x ?? 0);
      await tab2.page.evaluate((pos) => window.scrollTo(pos.x, pos.y), { x, y }).catch(() => {});
      return {};
    }
    case "drag": {
      const a = await resolveRef(tab2, step.from);
      if (a.oopif) {
        const b = await resolveRef(tab2, step.to);
        if (!b.oopif || b.oopif.frame !== a.oopif.frame)
          throw new BrowserError(ErrorCodes.BAD_PARAMS, "drag 暂不支持跨 iframe/主页面拖拽；同 iframe 内或先用坐标 click/scroll 组合");
        await a.oopif.handle.dragTo(b.oopif.handle, { timeout: 8000, force: true });
        return { rebound: a.rebound || b.rebound };
      }
      const b = await resolveRef(tab2, step.to);
      const ra = await scrollIntoViewAndRect(tab2, a.entry, a.worldId);
      const rb0 = await scrollIntoViewAndRect(tab2, b.entry, b.worldId);
      const ra2 = await scrollIntoViewAndRect(tab2, a.entry, a.worldId);
      const rb2 = await scrollIntoViewAndRect(tab2, b.entry, b.worldId);
      const steps = Math.max(2, Math.min(Number(step.steps ?? 12), 40));
      const { x: sx, y: sy } = ra2, { x: ex, y: ey } = rb2;
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: sx, y: sy, button: "none", buttons: 0 });
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: sx, y: sy, button: "left", buttons: 1, clickCount: 1 });
      for (let i = 1;i <= steps; i++) {
        const t = i / steps;
        await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: sx + (ex - sx) * t, y: sy + (ey - sy) * t, button: "left", buttons: 1 });
        await sleep(12);
      }
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: ex, y: ey, button: "left", buttons: 0, clickCount: 1 });
      return { rebound: a.rebound || b.rebound };
    }
    case "fill":
    case "type": {
      const text = String(step.text ?? "");
      const delayMs = step.delay_ms;
      const submit = step.submit;
      if (res.oopif) {
        const h = res.oopif.handle;
        const dis = await h.evaluate((el) => !!el.disabled).catch(() => false);
        if (dis)
          throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态`);
        await oopifClickAct(res.oopif);
        const editable = await oopifFocusEditable(res.oopif);
        if (step.type === "fill") {
          if (editable) {
            await h.evaluate((el) => {
              el.focus();
              const sel = getSelection();
              if (!sel)
                return;
              const r = document.createRange();
              r.selectNodeContents(el);
              sel.removeAllRanges();
              sel.addRange(r);
            }).catch(() => {});
            await h.press("Backspace").catch(() => {});
          } else {
            await h.evaluate((el) => {
              if (typeof el.select === "function")
                el.select();
            }).catch(() => {});
            await h.press(process.platform === "darwin" ? "Meta+a" : "Control+a").catch(() => {});
            await h.press("Backspace").catch(() => {});
          }
        }
        if (step.type === "type" && delayMs && delayMs > 0 && text)
          await h.type(text, { delay: Math.max(1, Math.min(Number(delayMs) || 0, 2000)) }).catch(() => {});
        else if (text)
          await h.evaluate((el, t) => {
            document.execCommand && document.execCommand("insertText", false, t);
          }, text).catch(() => {});
        if (step.type === "type" && submit)
          await h.press("Enter").catch(() => {});
        return withMatched({ rebound });
      }
      const oid = await objectIdFor(tab2, res);
      const r = await scrollIntoViewAndRect(tab2, oid, -1);
      if (r.disabled)
        throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态`);
      await clickAt(tab2, r.x, r.y);
      await sleep(30);
      await fillObject(tab2, oid, text, step.type === "fill" ? "fill" : "type", delayMs);
      if (step.type === "type" && submit)
        await pressKey(tab2, "Enter");
      return withMatched({ rebound });
    }
    case "select": {
      const value = String(step.value ?? "");
      if (res.oopif) {
        try {
          await res.oopif.handle.selectOption(value, { timeout: 5000 });
        } catch (e) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的下拉框 ${label} 选择 ${JSON.stringify(value)}：${e?.message ?? e}`);
        }
        return withMatched({ rebound });
      }
      const objectId = await objectIdFor(tab2, res);
      await selectObjectByHandle(tab2, objectId, value);
      return withMatched({ rebound });
    }
    case "check":
    case "uncheck": {
      const want = step.type === "check";
      if (res.oopif) {
        const cur = await res.oopif.handle.isChecked().catch(() => null);
        if (cur !== want)
          await res.oopif.handle.click({ timeout: 5000 });
        return withMatched({ rebound });
      }
      const objectId = await objectIdFor(tab2, res);
      await checkObjectByHandle(tab2, objectId, want);
      return withMatched({ rebound });
    }
    case "hover": {
      if (res.oopif) {
        try {
          await res.oopif.handle.hover({ timeout: 4000 });
        } catch {}
        return withMatched({ rebound });
      }
      const oid = await objectIdFor(tab2, res);
      const r = await scrollIntoViewAndRect(tab2, oid, -1);
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y, button: "none", buttons: 0 });
      return withMatched({ rebound });
    }
    case "press": {
      const key = String(step.key);
      if (step.ref || step.target) {
        if (res.oopif) {
          await oopifClickAct(res.oopif);
          await res.oopif.handle.press(key, { timeout: 4000 }).catch(() => {});
          return withMatched({ rebound });
        }
        const oid = await objectIdFor(tab2, res);
        const r = await scrollIntoViewAndRect(tab2, oid, -1);
        await clickAt(tab2, r.x, r.y);
        await pressKey(tab2, key);
        return withMatched({ rebound });
      }
      await pressKey(tab2, key);
      return {};
    }
    case "scroll": {
      if (step.ref) {
        const sres = await resolveRef(tab2, step.ref);
        if (sres.oopif) {
          try {
            await sres.oopif.handle.scrollIntoViewIfNeeded({ timeout: 1500 });
          } catch {}
          return {};
        }
        await scrollIntoViewAndRect(tab2, sres.entry, sres.worldId);
        if (!step.dy && !step.dx)
          return {};
      }
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 400, deltaX: step.dx ?? 0, deltaY: step.dy ?? 0 });
      return {};
    }
    case "upload": {
      const paths = step.paths;
      const ures = await resolveRef(tab2, step.ref);
      if (ures.oopif) {
        try {
          await ures.oopif.handle.setInputFiles(paths, { timeout: 5000 });
        } catch (e) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的文件输入框设置文件：${e?.message ?? e}`);
        }
        return { rebound: ures.rebound };
      }
      const objectId = await getObjectId(tab2, ures.entry, ures.worldId);
      const desc2 = await tab2.cdp.send("DOM.describeNode", { objectId });
      const backendNodeId = desc2?.node?.backendNodeId;
      if (!backendNodeId)
        throw new BrowserError(ErrorCodes.NOT_FOUND, "无法定位文件输入框");
      await tab2.cdp.send("DOM.setFileInputFiles", { files: paths, backendNodeId });
      return { rebound: ures.rebound };
    }
    case "back":
    case "forward":
    case "reload": {
      if (step.type === "back")
        await tab2.page.goBack({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
      else if (step.type === "forward")
        await tab2.page.goForward({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
      else
        await tab2.page.reload({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
      tab2.snapshot = undefined;
      return {};
    }
    default:
      throw new BrowserError(ErrorCodes.BAD_PARAMS, `未知动作类型：${step.type}`);
  }
}
var LOCATE_DECL, FIND_DECL, KEY_MAP;
var init_steps = __esm(() => {
  init_src();
  init_inject();
  init_snapshot();
  init_oopif();
  LOCATE_DECL = LOCATE_FN.trim().replace(/^\(loc,\s*gen\)\s*=>/, "function(loc, gen)");
  FIND_DECL = FIND_BY_INDEX_FN.trim().replace(/^\(idx\)\s*=>/, "function(idx)");
  KEY_MAP = {
    Enter: { key: "Enter", code: "Enter", keyCode: 13 },
    Tab: { key: "Tab", code: "Tab", keyCode: 9 },
    Escape: { key: "Escape", code: "Escape", keyCode: 27 },
    Backspace: { key: "Backspace", code: "Backspace", keyCode: 8 },
    ArrowDown: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 },
    ArrowUp: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
    ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 },
    ArrowRight: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 },
    PageDown: { key: "PageDown", code: "PageDown", keyCode: 34 },
    PageUp: { key: "PageUp", code: "PageUp", keyCode: 33 },
    Home: { key: "Home", code: "Home", keyCode: 36 },
    End: { key: "End", code: "End", keyCode: 35 },
    Delete: { key: "Delete", code: "Delete", keyCode: 46 }
  };
});

// packages/daemon/src/journal.ts
var exports_journal = {};
__export(exports_journal, {
  attachTabEvents: () => attachTabEvents,
  consoleErrorsSinceNav: () => consoleErrorsSinceNav,
  createJournal: () => createJournal,
  createNetState: () => createNetState,
  failedRequestsSinceNav: () => failedRequestsSinceNav,
  formatNet: () => formatNet,
  hasFetchRules: () => hasFetchRules,
  inflightRequests: () => inflightRequests,
  installValueWatch: () => installValueWatch,
  setBlockPattern: () => setBlockPattern,
  syncFetch: () => syncFetch,
  urlMatchPattern: () => urlMatchPattern
});
function urlMatchPattern(target, pattern) {
  if (!pattern)
    return true;
  const m = pattern.match(/^\/(.+)\/([dgimsuvy]*)$/);
  if (m) {
    try {
      return new RegExp(m[1], m[2].includes("i") ? m[2] : m[2] + "i").test(target);
    } catch {
      return false;
    }
  }
  if (pattern.includes("*")) {
    const BS = String.fromCharCode(92);
    const esc = pattern.split("*").map((p) => p.replace(/[.+?^${}()|[]\/]/g, BS + "$&")).join(".*");
    return new RegExp("^" + esc + "$").test(target);
  }
  return target === pattern || target.includes(pattern);
}
function createJournal() {
  const entries = [];
  let seq = 0;
  const consoleEntries = [];
  return {
    entries,
    consoleEntries,
    push(kind, text, meta) {
      seq++;
      entries.push(meta ? { seq, ts: Date.now(), kind, text, meta } : { seq, ts: Date.now(), kind, text });
      if (entries.length > JOURNAL_MAX)
        entries.splice(0, entries.length - JOURNAL_MAX);
      return seq;
    },
    pushConsole(c2) {
      seq++;
      const entry = { seq, ts: Date.now(), ...c2 };
      consoleEntries.push(entry);
      if (consoleEntries.length > CONSOLE_MAX)
        consoleEntries.splice(0, consoleEntries.length - CONSOLE_MAX);
      return entry.seq;
    },
    get cursor() {
      return seq;
    },
    get consoleCursor() {
      return consoleEntries.length ? consoleEntries[consoleEntries.length - 1].seq : 0;
    },
    since(since, limit, kinds) {
      let items = entries.filter((e) => e.seq > since);
      if (kinds?.length)
        items = items.filter((e) => kinds.includes(e.kind));
      return { items: items.slice(0, limit), total: items.length };
    }
  };
}
function createNetState() {
  return { requests: new Map, order: [], blocked: [], mock: [], rewrite: [], lastActivityAt: 0 };
}
function markNavigation(tab2) {
  tab2.net.navMark = { ts: Date.now(), journalSeq: tab2.journal.cursor, consoleSeq: tab2.journal.consoleCursor, netSeq };
}
function consoleErrorsSinceNav(tab2) {
  const since = tab2.net.navMark?.consoleSeq ?? 0;
  return tab2.journal.consoleEntries.filter((c2) => c2.seq > since && (c2.level === "error" || c2.level === "exception"));
}
function failedRequestsSinceNav(tab2) {
  const since = tab2.net.navMark?.netSeq ?? 0;
  return tab2.net.order.filter((r) => r.seq > since && (r.failed || (r.status ?? 0) >= 400));
}
function inflightRequests(tab2) {
  const now = Date.now();
  return tab2.net.order.filter((r) => !r.finished && !r.failed && now - r.ts < 30000).length;
}
function attachTabEvents(tab2, cdp) {
  const j = tab2.journal;
  const cleanUrl = (u) => String(u || "").slice(0, 160);
  cdp.on("Network.requestWillBeSent", (e) => {
    const p = e.params ?? e;
    const req = {
      seq: ++netSeq,
      id: String(p.requestId ?? ""),
      url: cleanUrl(p.request?.url ?? ""),
      method: String(p.request?.method ?? "GET"),
      resourceType: p.type,
      ts: Date.now()
    };
    try {
      if (p.request?.headers) {
        const h = {};
        for (const [k, v] of Object.entries(p.request.headers)) {
          const lk = k.toLowerCase();
          h[k] = lk === "authorization" || lk === "cookie" ? "••••" : String(v).slice(0, 200);
        }
        req.reqHeaders = h;
      }
      if (p.request?.postData)
        req.postData = String(p.request.postData).slice(0, 2048);
    } catch {}
    tab2.net.requests.set(req.id, req);
    tab2.net.order.push(req);
    tab2.net.lastActivityAt = Date.now();
    if (tab2.net.order.length > NET_MAX) {
      const old = tab2.net.order.splice(0, tab2.net.order.length - NET_MAX);
      for (const o of old)
        if (tab2.net.requests.get(o.id) === o)
          tab2.net.requests.delete(o.id);
    }
    if (tab2.net.blocked.some((pat) => req.url.includes(pat))) {
      j.push("network", `blocked ${req.method} ${req.url}`);
    }
  });
  cdp.on("Network.responseReceived", (e) => {
    const p = e.params ?? e;
    const req = tab2.net.requests.get(String(p.requestId ?? ""));
    if (!req)
      return;
    req.status = Number(p.response?.status ?? 0);
    req.resourceType = req.resourceType ?? p.type;
    try {
      req.mime = String(p.response?.mimeType ?? "") || undefined;
      req.durationMs = Date.now() - req.ts;
      const rh = {};
      for (const [k, v] of Object.entries(p.response?.headers ?? {})) {
        rh[k] = k.toLowerCase() === "set-cookie" ? "••••" : String(v).slice(0, 200);
      }
      req.respHeaders = rh;
    } catch {}
    tab2.net.lastActivityAt = Date.now();
    if (req.status >= 400)
      j.push("network", `HTTP ${req.status} ${req.method} ${req.url}`);
  });
  cdp.on("Network.loadingFailed", (e) => {
    const p = e.params ?? e;
    const req = tab2.net.requests.get(String(p.requestId ?? ""));
    if (!req)
      return;
    req.failed = true;
    req.error = String(p.errorText ?? "failed");
    tab2.net.lastActivityAt = Date.now();
    if (req.error === "Failed")
      j.push("network", `failed ${req.method} ${req.url} (${req.error})`);
  });
  cdp.on("Network.loadingFinished", (e) => {
    const p = e.params ?? e;
    const req = tab2.net.requests.get(String(p.requestId ?? ""));
    if (req)
      req.finished = true;
    tab2.net.lastActivityAt = Date.now();
  });
  cdp.on("Page.frameNavigated", (e) => {
    const p = e.params ?? e;
    const frame = p.frame ?? {};
    if (frame.parentId)
      return;
    j.push("navigate", `→ ${cleanUrl(frame.url)}`);
    markNavigation(tab2);
    tab2.onNavigate?.();
  });
  cdp.on("Page.navigatedWithinDocument", (e) => {
    const p = e.params ?? e;
    j.push("navigate", `# ${cleanUrl(p.url)}`);
    markNavigation(tab2);
  });
  cdp.on("Page.javascriptDialogOpening", (e) => {
    const p = e.params ?? e;
    j.push("dialog", `${p.type}: ${String(p.message ?? "").slice(0, 120)}`);
  });
  cdp.on("Page.downloadWillBegin", (e) => {
    const p = e.params ?? e;
    j.push("download", `${p.suggestedFilename ?? "download"}`);
  });
  cdp.on("Runtime.consoleAPICalled", (e) => {
    const p = e.params ?? e;
    const level = String(p.type ?? "log");
    const text = (p.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 400);
    let loc;
    try {
      const st = p.stackTrace?.callFrames?.[0];
      if (st)
        loc = `${st.url || st.scriptId}:${st.lineNumber + 1}:${st.columnNumber + 1}`;
    } catch {}
    j.pushConsole({ level, text, ...loc ? { loc } : {} });
    if (level === "error" || level === "warning")
      j.push("console", `${level}: ${text.slice(0, 160)}`);
  });
  cdp.on("Runtime.exceptionThrown", (e) => {
    const p = e.params ?? e;
    const d = p.exceptionDetails ?? {};
    const full = String(d.exception?.description ?? d.text ?? "");
    const lines = full.split(`
`);
    const text = lines[0].slice(0, 400);
    const stack = lines.slice(1, 5).map((l) => l.trim()).filter(Boolean).join(" | ").slice(0, 500) || undefined;
    let loc;
    try {
      if (d.url)
        loc = `${d.url}:${(d.lineNumber ?? 0) + 1}:${(d.columnNumber ?? 0) + 1}`;
    } catch {}
    j.pushConsole({ level: "exception", text, ...stack ? { stack } : {}, ...loc ? { loc } : {} });
    j.push("exception", text.slice(0, 160));
  });
  cdp.on("DOM.documentUpdated", () => {
    j.push("dom", "DOM updated");
  });
  cdp.on("Fetch.requestPaused", async (e) => {
    const p = e.params ?? e;
    const url = String(p.request?.url ?? "");
    const mk = tab2.net.mock.find((m) => urlMatchPattern(url, m.pattern));
    if (mk) {
      try {
        if (mk.delayMs && mk.delayMs > 0)
          await new Promise((r) => setTimeout(r, Math.min(Number(mk.delayMs) || 0, 30000)));
        const headers = { "content-type": "application/json; charset=utf-8" };
        if (mk.headers)
          for (const [k, v] of Object.entries(mk.headers))
            headers[k.toLowerCase()] = String(v);
        if (mk.headers && !Object.keys(mk.headers).some((k) => k.toLowerCase() === "content-type"))
          headers["content-type"] = "text/plain; charset=utf-8";
        await cdp.send("Fetch.fulfillRequest", {
          requestId: p.requestId,
          responseCode: Number(mk.status ?? 200),
          responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })),
          body: Buffer.from(String(mk.body ?? ""), "utf8").toString("base64")
        });
        j.push("network", `mocked ${p.request?.method ?? "GET"} ${url}`);
        try {
          for (const r of tab2.net.order)
            if (r.url === p.request?.url?.slice(0, 160) && !r.finished)
              r.mocked = true;
        } catch {}
      } catch {}
      return;
    }
    const rw = tab2.net.rewrite.find((r) => urlMatchPattern(url, r.pattern));
    if (rw) {
      try {
        await cdp.send("Fetch.continueRequest", { requestId: p.requestId, url: rw.url });
      } catch {}
      return;
    }
    if (tab2.net.blocked.some((pat) => url.includes(pat))) {
      try {
        await cdp.send("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" });
      } catch {}
    } else {
      try {
        await cdp.send("Fetch.continueRequest", { requestId: p.requestId });
      } catch {}
    }
  });
}
async function setBlockPattern(cdp, net, op, pattern) {
  if (op === "block" && pattern) {
    if (!net.blocked.includes(pattern))
      net.blocked.push(pattern);
  } else if (op === "unblock" && pattern) {
    net.blocked = net.blocked.filter((p) => p !== pattern);
  } else if (op === "clear") {
    net.blocked = [];
  }
  await syncFetch(cdp, net);
}
function hasFetchRules(net) {
  return net.blocked.length > 0 || net.mock.length > 0 || net.rewrite.length > 0;
}
async function syncFetch(cdp, net) {
  try {
    if (hasFetchRules(net)) {
      await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
    } else {
      await cdp.send("Fetch.disable");
    }
  } catch {}
}
function formatNet(net, limit = 30) {
  const list = net.order.slice(-limit).reverse();
  if (!list.length)
    return "（没有网络请求）";
  const lines = list.map((r) => {
    const st = r.failed ? `✗ ${r.error}` : r.status ? String(r.status) : r.finished ? "…" : "…";
    return `#${r.seq} ${st} ${r.method} ${r.url}${r.resourceType ? ` (${r.resourceType})` : ""}${r.mocked ? " [mock]" : ""}`;
  });
  const failed = net.order.filter((r) => r.failed).length;
  const errs = net.order.filter((r) => (r.status ?? 0) >= 400).length;
  const head = `最近 ${list.length} 条（共 ${net.order.length} 条，失败 ${failed}，HTTP≥400 ${errs}，拦截规则 ${net.blocked.length}，mock ${net.mock?.length ?? 0}，rewrite ${net.rewrite?.length ?? 0}）`;
  return head + `
` + lines.join(`
`);
}
function installValueWatch() {}
var JOURNAL_MAX = 500, NET_MAX = 300, CONSOLE_MAX = 300, netSeq = 0;

// packages/daemon/src/policy.ts
function defaultPolicy() {
  return { allowDomains: [], denyDomains: [], confirmSensitive: true, rememberedRules: {}, confirmTimeoutMs: 60000 };
}
function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:")
      return;
    return u.hostname.toLowerCase();
  } catch {
    return;
  }
}
function domainAllowed(host, policy) {
  const h = host.toLowerCase();
  for (const d of policy.denyDomains) {
    if (matchDomain(h, d))
      return false;
  }
  if (policy.allowDomains.length === 0)
    return true;
  return policy.allowDomains.some((d) => matchDomain(h, d));
}
function matchDomain(host, pattern) {
  const p = pattern.toLowerCase().replace(/^\*\./, "").replace(/^\./, "");
  if (!p)
    return false;
  return host === p || host.endsWith("." + p);
}
function assertUrlAllowed(url, policy) {
  const host = hostOf(url);
  if (!host)
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `只允许 http/https：${url.slice(0, 80)}`);
  if (!domainAllowed(host, policy)) {
    const denied = policy.denyDomains.find((d) => matchDomain(host, d));
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, denied ? `域名 ${host} 在拒绝列表中` : `域名 ${host} 不在白名单中（/browser allow <domain> 可添加）`, { host });
  }
}
function checkSensitive(step, hints, extraSensitiveText) {
  const type = String(step?.type ?? "");
  if (type === "upload") {
    return { type, summary: `上传文件 ${Array.isArray(step.paths) ? step.paths.length : 0} 个到 ${step.ref}`, rule: "upload" };
  }
  if (type === "eval") {
    return { type, summary: `在页面执行 JS：${String(step.code ?? "").slice(0, 60)}`, rule: "eval" };
  }
  if (type === "select" && hints?.name && DEFAULT_SENSITIVE_TEXT.some((t) => hints.name.includes(t))) {
    return;
  }
  if (type === "click" || type === "type" || type === "press") {
    const name = hints?.name ?? "";
    const text = type === "press" && step.key === "Enter" ? `${name} [Enter]` : name;
    const rule = sensitiveTextRule(hints?.name ?? "", extraSensitiveText);
    if (rule)
      return { type, summary: `点击/提交 "${text}"（触发规则 ${rule}）`, rule };
    if (hints?.download || hints?.href && DOWNLOAD_EXT.test(hints.href)) {
      return { type, summary: `下载 ${hints?.href ?? hints?.name ?? ""}`.slice(0, 120), rule: "download" };
    }
    if (hints?.inPasswordForm && (type === "click" || type === "press" && step.key === "Enter")) {
      return { type, summary: `提交包含密码框的表单（${hints.name || "按钮"}）`, rule: "password-form" };
    }
  }
  return;
}
function sensitiveTextRule(name, extra) {
  if (!name)
    return;
  for (const t of [...DEFAULT_SENSITIVE_TEXT, ...extra ?? []]) {
    if (t && name.includes(t))
      return `text:${t}`;
  }
  return;
}
var DEFAULT_SENSITIVE_TEXT, DOWNLOAD_EXT;
var init_policy = __esm(() => {
  init_src();
  DEFAULT_SENSITIVE_TEXT = [
    "删除",
    "删除账户",
    "注销",
    "支付",
    "付款",
    "购买",
    "下单",
    "提交订单",
    "确认支付",
    "立即支付",
    "Delete",
    "Remove account",
    "Close account",
    "Pay",
    "Purchase",
    "Buy now",
    "Checkout",
    "Place order",
    "Unsubscribe",
    "Cancel subscription"
  ];
  DOWNLOAD_EXT = /\.(zip|exe|msi|dmg|pkg|apk|tar|gz|7z|rar|pdf|docx?|xlsx?|pptx?)(\?|#|$)/i;
});

// packages/daemon/src/assert_core.ts
import { writeFileSync as writeFileSync2, readdirSync as readdirSync3, statSync as statSync3, unlinkSync } from "node:fs";
import { join as join4 } from "node:path";
function urlMatch2(target, pattern) {
  if (!pattern)
    return true;
  const m = pattern.match(/^\/(.+)\/([dgimsuvy]*)$/);
  if (m) {
    try {
      return new RegExp(m[1], m[2].includes("i") ? m[2] : m[2] + "i").test(target);
    } catch {
      return false;
    }
  }
  if (pattern.includes("*")) {
    const esc = pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    return new RegExp("^" + esc + "$").test(target);
  }
  return target === pattern || target.includes(pattern);
}
function hasCheck(o) {
  return ["url", "text", "selector", "ref", "target", "visible", "checked", "value", "count", "no_console_errors", "no_failed_requests"].some((k) => o[k] !== undefined && o[k] !== "");
}
async function readElementState(tab2, o) {
  const loc = o.target && typeof o.target === "object" ? o.target : undefined;
  if (loc) {
    const steps = await Promise.resolve().then(() => (init_steps(), {}));
    const t = await resolveLocator(tab2, loc, 1200).catch((e) => e);
    if (t instanceof Error || !t)
      return { found: false };
    try {
      if (t.kind === "oopif") {
        const info = await t.oopif.handle.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return { visible: !(cs.display === "none" || cs.visibility === "hidden" || r.width <= 0 || r.height <= 0), checked: el.type === "checkbox" || el.type === "radio" ? !!el.checked : undefined, value: el.value !== undefined && el.value !== null && String(el.tagName).match(/INPUT|TEXTAREA|SELECT/) ? String(el.value) : undefined };
        }).catch(() => ({ found: false }));
        return { found: true, ...info, matched: t.matched };
      }
      const state = await elementStateByObjectId(tab2, t.objectId);
      return { found: true, ...state, matched: t.matched };
    } catch {
      return { found: false };
    }
  }
  const sel = o.selector || o.ref || "";
  if (!sel)
    return { found: false };
  if (sel.startsWith("@")) {
    try {
      const steps = await Promise.resolve().then(() => (init_steps(), {}));
      const res = await resolveRef(tab2, sel);
      if (res.oopif) {
        const info = await res.oopif.handle.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return { visible: !(cs.display === "none" || cs.visibility === "hidden" || r.width <= 0 || r.height <= 0), checked: el.type === "checkbox" || el.type === "radio" ? !!el.checked : undefined, value: el.value !== undefined && el.value !== null && String(el.tagName).match(/INPUT|TEXTAREA|SELECT/) ? String(el.value) : undefined };
        }).catch(() => ({ found: false }));
        return { found: true, ...info };
      }
      const state = await elementStateByObjectId(tab2, await getObjectId(tab2, res.entry, res.worldId));
      return { found: true, ...state };
    } catch {
      return { found: false };
    }
  }
  const res = await tab2.page.evaluate((arg) => {
    let el = null;
    try {
      el = document.querySelector(arg.sel);
    } catch {
      el = null;
    }
    if (!el)
      return { found: false };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const vis = !(cs.display === "none" || cs.visibility === "hidden" || r.width <= 0 || r.height <= 0);
    return { found: true, visible: vis, checked: el.type === "checkbox" || el.type === "radio" ? !!el.checked : undefined, value: el.value !== undefined && el.value !== null && String(el.tagName).match(/INPUT|TEXTAREA|SELECT/) ? String(el.value) : undefined };
  }, { sel }).catch(() => ({ found: false }));
  return res;
}
async function runChecks(tab2, o) {
  if (!hasCheck(o))
    throw Object.assign(new Error("需要至少一个条件（text / url / selector / target / visible / checked / value / count / no_console_errors / no_failed_requests）"), { code: "BAD_PARAMS" });
  const checks = [];
  const add = (name, ok2, expected, actual) => {
    checks.push({ name, ok: ok2, expected, actual });
  };
  if (o.url !== undefined) {
    const cur = tab2.page.url();
    add("url", urlMatch2(cur, String(o.url)), o.url, cur);
  }
  if (o.text !== undefined) {
    const t = String(o.text);
    const has = await tab2.page.evaluate((x) => (document.body?.innerText ?? "").includes(x), t).catch(() => false);
    add("text", has, t, has ? "found" : "not found");
  }
  const wantState = o.visible !== undefined || o.checked !== undefined || o.value !== undefined;
  const selAny = o.selector || o.ref || o.target;
  if (selAny && wantState) {
    const res = await readElementState(tab2, o);
    if (o.visible !== undefined)
      add("visible", !!res.found && !!res.visible === !!o.visible, o.visible, res.found ? !!res.visible : "element not found");
    if (o.checked !== undefined)
      add("checked", !!res.found && !!res.checked === !!o.checked, o.checked, res.found ? !!res.checked : "element not found");
    if (o.value !== undefined)
      add("value", !!res.found && String(res.value ?? "") === String(o.value), o.value, res.found ? res.value : "element not found");
  }
  if (o.count !== undefined) {
    let n = 0;
    if (o.target && typeof o.target === "object") {
      const steps = await Promise.resolve().then(() => (init_steps(), {}));
      n = await countLocator(tab2, o.target).catch(() => 0);
    } else if (o.selector) {
      n = await tab2.page.evaluate((x) => {
        try {
          return document.querySelectorAll(x).length;
        } catch {
          return 0;
        }
      }, o.selector).catch(() => 0);
    }
    add("count", n === Number(o.count), Number(o.count), n);
  }
  if (o.no_console_errors) {
    const errs = consoleErrorsSinceNav(tab2);
    add("no_console_errors", errs.length === 0, 0, errs.slice(-3).map((e) => ({ level: e.level, text: e.text.slice(0, 200), loc: e.loc })));
  }
  if (o.no_failed_requests) {
    const fails = failedRequestsSinceNav(tab2);
    add("no_failed_requests", fails.length === 0, 0, fails.slice(-5).map((r) => ({ status: r.status ?? r.error, method: r.method, url: r.url })));
  }
  const ok2 = checks.every((c2) => c2.ok);
  const fmt = (v) => {
    try {
      const s2 = JSON.stringify(v);
      return s2 === undefined ? "undefined" : s2;
    } catch {
      return String(v);
    }
  };
  return { ok: ok2, checks, message: ok2 ? "✓ 全部通过" : checks.filter((c2) => !c2.ok).map((c2) => `✗ ${c2.name}: 期望 ${fmt(c2.expected)}，实际 ${fmt(c2.actual).slice(0, 300)}`).join("；") };
}
async function runChecksUntil(tab2, o, timeoutMs2 = 5000) {
  const deadline2 = Date.now() + Math.max(0, Math.min(Number(timeoutMs2) || 0, 60000));
  for (;; ) {
    const r = await runChecks(tab2, o);
    if (r.ok || Date.now() >= deadline2)
      return r;
    await new Promise((res) => setTimeout(res, 120));
  }
}
function rotateReports(dir, keep = 50) {
  try {
    const files = readdirSync3(dir).filter((f) => f.endsWith("-fail.md")).map((f) => ({ f, t: statSync3(join4(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const x of files.slice(keep)) {
      try {
        unlinkSync(join4(dir, x.f));
        const j = join4(dir, x.f.replace(/-fail\.md$/, "-fail.json"));
        try {
          unlinkSync(j);
        } catch {}
      } catch {}
    }
  } catch {}
}
async function buildEvidence(tab2, opts2) {
  const dirs = paths();
  ensureDir(dirs.reports);
  ensureDir(dirs.shots);
  const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15);
  const base = `${ts}-${Math.random().toString(36).slice(2, 6)}`;
  const mdPath = join4(dirs.reports, `${base}-fail.md`);
  const jsonPath = join4(dirs.reports, `${base}-fail.json`);
  const shotPath = join4(dirs.shots, `evidence-${base}.png`);
  let screenshot;
  try {
    await tab2.page.screenshot({ path: shotPath, type: "png", timeout: 5000 });
    screenshot = shotPath;
  } catch {}
  const consoleErrs = consoleErrorsSinceNav(tab2).slice(-20).map((e) => ({ level: e.level, text: e.text.slice(0, 300), loc: e.loc, stack: e.stack?.slice(0, 300) }));
  const failedReqs = failedRequestsSinceNav(tab2).slice(-20).map((r) => ({ status: r.status ?? r.error, method: r.method, url: r.url, resourceType: r.resourceType }));
  const recent = tab2.journal.entries.slice(-10).map((e) => ({ seq: e.seq, kind: e.kind, text: e.text }));
  const url = tab2.page.url();
  const report = {
    ts: Date.now(),
    sessionId: opts2.sessionId,
    tab: tab2.id,
    sid: opts2.sid,
    url,
    title: opts2.title ?? "",
    checks: opts2.checks,
    message: opts2.message,
    consoleErrors: consoleErrs,
    failedRequests: failedReqs,
    recentJournal: recent,
    screenshot
  };
  try {
    writeFileSync2(jsonPath, JSON.stringify(report, null, 2), "utf8");
  } catch {}
  const lines = [];
  lines.push(`# 断言失败证据包 ${new Date(report.ts).toISOString()}`);
  lines.push(`URL: ${url}`);
  if (opts2.title)
    lines.push(`标题: ${opts2.title}`);
  lines.push(`tab=${tab2.id} sid=${opts2.sid ?? ""} session=${opts2.sessionId ?? ""}`);
  lines.push("", "## 断言", ...opts2.checks.map((c2) => `- ${c2.ok ? "✓" : "✗"} ${c2.name}: 期望 ${JSON.stringify(c2.expected)}，实际 ${JSON.stringify(c2.actual).slice(0, 200)}`));
  lines.push("", `## Console 错误（自上次导航以来，${consoleErrs.length} 条）`);
  if (!consoleErrs.length)
    lines.push("- （无）");
  for (const e of consoleErrs)
    lines.push(`- [${e.level}] ${e.text.slice(0, 200)}${e.loc ? ` (${e.loc})` : ""}`);
  lines.push("", `## 失败请求（自上次导航以来，${failedReqs.length} 条）`);
  if (!failedReqs.length)
    lines.push("- （无）");
  for (const r of failedReqs)
    lines.push(`- ${r.method} ${r.url} → ${r.status}`);
  lines.push("", "## 最近事件");
  for (const e of recent)
    lines.push(`- #${e.seq} [${e.kind}] ${e.text.slice(0, 200)}`);
  if (screenshot)
    lines.push("", `截图: ${screenshot}`);
  const md = lines.join(`
`);
  try {
    writeFileSync2(mdPath, md, "utf8");
  } catch {}
  rotateReports(dirs.reports, 50);
  return { path: mdPath, md, ...screenshot ? { screenshot } : {} };
}
var init_assert_core = __esm(() => {
  init_paths();
});

// packages/daemon/src/trace.ts
import { appendFileSync, existsSync as existsSync4, mkdirSync as mkdirSync3, readFileSync as readFileSync3, statSync as statSync4 } from "node:fs";
import { join as join5 } from "node:path";
function tracePath(sessionId2) {
  const dir = join5(paths().data, "traces");
  if (!existsSync4(dir))
    mkdirSync3(dir, { recursive: true });
  const safe = sessionId2.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 80) || "default";
  return join5(dir, `${safe}.jsonl`);
}
function redact(value, depth = 0) {
  if (depth > 6)
    return "[deep]";
  if (value === null || value === undefined)
    return value;
  if (typeof value === "string") {
    if (value.length > 2000)
      return value.slice(0, 2000) + `…(${value.length})`;
    return value;
  }
  if (typeof value !== "object")
    return value;
  if (Array.isArray(value))
    return value.slice(0, 40).map((v) => redact(v, depth + 1));
  if (Array.isArray(value.steps)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === "steps") {
        out[k] = v.map((st) => {
          if (st && (st.type === "fill" || st.type === "type") && typeof st.text === "string") {
            return { ...st, text: "••••(" + st.text.length + ")" };
          }
          return redact(st, depth + 1);
        });
      } else if (SECRET_KEY.test(k) && (typeof v === "string" || typeof v === "number"))
        out[k] = "••••";
      else
        out[k] = redact(v, depth + 1);
    }
    return out;
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (SECRET_KEY.test(k) && (typeof v === "string" || typeof v === "number"))
      out[k] = "••••";
    else if (k === "values" && v && typeof v === "object") {
      const maskMap = (x) => x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([kk, vv]) => [kk, typeof vv === "string" ? "••••(" + vv.length + ")" : Array.isArray(vv) ? vv.map(maskMap) : maskMap(vv)])) : typeof x === "string" ? "••••(" + x.length + ")" : x;
      const maskArr = (x) => x.map((it) => it && typeof it === "object" ? Object.fromEntries(Object.entries(it).map(([kk, vv]) => [kk, kk === "label" || kk === "name" || kk === "ref" || kk === "op" ? vv : typeof vv === "string" ? "••••(" + vv.length + ")" : vv])) : maskMap(it));
      out[k] = Array.isArray(v) ? maskArr(v) : maskMap(v);
    } else
      out[k] = redact(v, depth + 1);
  }
  return out;
}
function appendTrace(entry) {
  try {
    const p = tracePath(entry.sessionId);
    appendFileSync(p, JSON.stringify({ ...entry, params: redact(entry.params) }) + `
`, "utf8");
  } catch {}
}
function traceInfo(sessionId2) {
  const p = tracePath(sessionId2);
  let entries = 0;
  let bytes = 0;
  try {
    if (existsSync4(p)) {
      bytes = statSync4(p).size;
      entries = readFileSync3(p, "utf8").split(`
`).filter(Boolean).length;
    }
  } catch {}
  return { path: p, entries, bytes };
}
function readTraceTail(sessionId2, n = 20) {
  const p = tracePath(sessionId2);
  try {
    if (!existsSync4(p))
      return [];
    const lines = readFileSync3(p, "utf8").split(`
`).filter(Boolean);
    return lines.slice(-n);
  } catch {
    return [];
  }
}
var SECRET_KEY;
var init_trace = __esm(() => {
  init_paths();
  SECRET_KEY = /pass(word)?|secret|token|cookie|authorization|api[-_]?key/i;
});

// packages/daemon/src/main.ts
import { existsSync as existsSync5, readFileSync as readFileSync4, unlinkSync as unlinkSync2, writeFileSync as writeFileSync3 } from "node:fs";
import { randomBytes as randomBytes2 } from "node:crypto";
import { join as join8 } from "node:path";
import { createServer } from "node:http";

// node_modules/.bun/ws@8.23.3/node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// packages/daemon/src/main.ts
init_src();
init_paths();

// packages/daemon/src/kernel/kernel.ts
init_src();
init_paths();
import { createRequire as createRequire2 } from "node:module";
import { spawn as spawnChild } from "node:child_process";
import { existsSync as existsSync3, mkdirSync as mkdirSync2, mkdtempSync, readFileSync as readFileSync2, rmSync, writeFileSync } from "node:fs";
import { join as join3 } from "node:path";

// packages/daemon/src/kernel/locate.ts
init_src();
init_paths();
import { existsSync as existsSync2, readdirSync as readdirSync2, statSync as statSync2 } from "node:fs";
import { basename, join as join2, resolve as resolve2 } from "node:path";
var FORBIDDEN_PATTERNS = [
  /(^|[\\/])msedge(\.exe)?$/i,
  /[\\/]Microsoft[\\/]Edge[\\/]/i,
  /[\\/]Google[\\/]Chrome(?!-for-Testing| SxS)[\\/]/i,
  /[\\/]google-chrome(-stable|-beta|-unstable)?$/i
];
function assertAllowedKernel(executablePath) {
  const p = resolve2(executablePath);
  const name = basename(p).toLowerCase();
  if (name === "msedge.exe" || name === "msedge" || FORBIDDEN_PATTERNS.some((re) => re.test(p))) {
    throw new BrowserError(ErrorCodes.KERNEL_MISSING, `Refusing to use a non-open / disallowed browser at ${p}. ` + "dsh-ai-browser only launches an open-source Chromium build (Playwright build, chrome-for-testing, or ungoogled-chromium).", { executablePath: p });
  }
}
function isExecutableFile(p) {
  try {
    return statSync2(p).isFile();
  } catch {
    return false;
  }
}
function kernelPreference() {
  const v = (process.env.AIB_KERNEL_PREF || "").toLowerCase();
  if (v === "headless" || v === "headless-shell")
    return "headless-shell";
  if (v === "chromium")
    return "chromium";
  return "any";
}
function findInBrowsersDir(dir, pref = "any") {
  if (!existsSync2(dir))
    return;
  let entries;
  try {
    entries = readdirSync2(dir);
  } catch {
    return;
  }
  const pick = (pred) => entries.filter(pred).map((e) => ({ e, mtime: statSync2(join2(dir, e)).mtimeMs })).sort((a, b) => b.mtime - a.mtime)[0]?.e;
  const findShell = () => {
    const hsDir = pick((e) => e.startsWith("chromium_headless_shell-"));
    if (hsDir) {
      const base = join2(dir, hsDir);
      for (const sub of readdirSync2(base)) {
        for (const exe of ["chrome-headless-shell.exe", "chrome-headless-shell"]) {
          const cand = join2(base, sub, exe);
          if (isExecutableFile(cand)) {
            return { executablePath: cand, kind: "playwright-build", flavor: "headless-shell", reason: `found in ${base}` };
          }
        }
      }
    }
    return;
  };
  const findFull = () => {
    const chDir = pick((e) => e.startsWith("chromium-"));
    if (chDir) {
      const base = join2(dir, chDir);
      for (const sub of ["chrome-win64", "chrome-win", "chrome-linux", "chrome-mac"]) {
        for (const exe of ["chrome.exe", "chrome"]) {
          const cand = join2(base, sub, exe);
          if (isExecutableFile(cand)) {
            return { executablePath: cand, kind: "playwright-build", flavor: "chromium", reason: `found in ${base}` };
          }
        }
      }
    }
    return;
  };
  const findLoose = () => {
    for (const e of entries) {
      const base = join2(dir, e);
      try {
        if (!statSync2(base).isDirectory())
          continue;
      } catch {
        continue;
      }
      for (const sub of ["chrome-headless-shell-win64", "chrome-win64", "chrome-win"]) {
        const cand = join2(base, sub, "chrome-headless-shell.exe");
        if (isExecutableFile(cand)) {
          return { executablePath: cand, kind: "chrome-for-testing", flavor: "headless-shell", reason: `found in ${join2(base, sub)}` };
        }
        const cand2 = join2(base, sub, "chrome.exe");
        if (isExecutableFile(cand2)) {
          return { executablePath: cand2, kind: "chrome-for-testing", flavor: "chromium", reason: `found in ${join2(base, sub)}` };
        }
      }
    }
    return;
  };
  if (pref === "headless-shell")
    return findShell() ?? findLoose();
  if (pref === "chromium")
    return findFull() ?? findLoose();
  return findFull() ?? findLoose() ?? findShell();
  return;
}
function resolveKernel(extraDir) {
  const explicit = process.env.AIB_CHROMIUM_EXECUTABLE;
  if (explicit) {
    const p = resolve2(explicit);
    assertAllowedKernel(p);
    if (!isExecutableFile(p)) {
      throw new BrowserError(ErrorCodes.KERNEL_MISSING, `AIB_CHROMIUM_EXECUTABLE points to a missing file: ${p}`);
    }
    return {
      executablePath: p,
      kind: "custom",
      flavor: /headless[-_]?shell/i.test(p) ? "headless-shell" : "chromium",
      reason: "AIB_CHROMIUM_EXECUTABLE"
    };
  }
  const dirs = [extraDir, paths().browsers].filter(Boolean);
  for (const d of dirs) {
    const found = findInBrowsersDir(d, kernelPreference());
    if (found) {
      assertAllowedKernel(found.executablePath);
      return found;
    }
  }
  throw new BrowserError(ErrorCodes.KERNEL_MISSING, "No open-source Chromium kernel found. Install one with: " + "`bun run install-kernel` (downloads Playwright's Chromium headless shell into .browsers), " + "or set AIB_CHROMIUM_EXECUTABLE to an ungoogled-chromium / chrome-for-testing binary. " + "Edge and system Chrome are not accepted.", { searched: dirs });
}

// packages/daemon/src/kernel/kernel.ts
var require2 = createRequire2(import.meta.url);
var pw;
function playwright() {
  if (pw)
    return pw;
  const candidates = [];
  const add = (dir) => {
    if (dir)
      candidates.push(join3(dir, "node_modules", "playwright-core"));
  };
  add(process.env.AIB_PLAYWRIGHT_DIR);
  add(paths().root);
  add(process.env.AIB_HOME || paths().data);
  add(join3(paths().root, "packages", "daemon"));
  for (const c2 of candidates) {
    try {
      if (existsSync3(c2)) {
        pw = require2(c2);
        return pw;
      }
    } catch {}
  }
  try {
    pw = require2("playwright-core");
    return pw;
  } catch (e) {
    throw new BrowserError(ErrorCodes.KERNEL_MISSING, `找不到 playwright-core：${e?.message ?? e}。请设置 AIB_PLAYWRIGHT_DIR 指向含 node_modules/playwright-core 的目录`);
  }
}
var CHROMIUM_ARGS = [
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-background-networking",
  "--disable-sync",
  "--disable-component-update",
  "--disable-domain-reliability",
  "--disable-breakpad",
  "--mute-audio",
  "--disable-features=Translate,MediaRouter,OptimizationHints",
  "--window-size=1280,880"
];

class Kernel {
  resolution;
  opts;
  server;
  browser;
  info;
  starting;
  tempDir;
  savedEnv;
  generation = 0;
  child;
  onDisconnected;
  constructor(opts2) {
    this.opts = opts2;
    this.resolution = resolveKernel();
  }
  buildArgs() {
    const vp = this.opts.viewport ?? { width: 1280, height: 800 };
    return [
      ...CHROMIUM_ARGS,
      `--window-size=${vp.width},${vp.height + 80}`,
      "--disable-popup-blocking",
      ...this.opts.extraArgs ?? []
    ];
  }
  async ensure() {
    if (this.browser?.isConnected?.())
      return;
    if (this.starting)
      return this.starting;
    this.starting = this.doStart();
    try {
      await this.starting;
    } finally {
      this.starting = undefined;
    }
  }
  async doStart() {
    const headless = this.resolution.flavor === "headless-shell" ? true : this.opts.headless;
    const tmpRoot = ensureDir(join3(paths().data, "tmp"));
    this.tempDir = mkdtempSync(join3(tmpRoot, "kernel-"));
    this.savedEnv = { tmp: process.env.TMP, temp: process.env.TEMP, tmpdir: process.env.TMPDIR };
    process.env.TMP = this.tempDir;
    process.env.TEMP = this.tempDir;
    process.env.TMPDIR = this.tempDir;
    const userDataDir = join3(this.tempDir, "profile");
    try {
      mkdirSync2(userDataDir, { recursive: true });
    } catch {}
    const { chromium } = playwright();
    let server;
    let browser;
    if (process.platform === "win32") {
      const args = [
        `--user-data-dir=${userDataDir}`,
        "--remote-debugging-port=0",
        "--no-sandbox",
        "--no-startup-window",
        ...headless ? ["--headless", "--hide-scrollbars", "--mute-audio", "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4"] : [],
        ...this.buildArgs()
      ];
      const child = spawnChild(this.resolution.executablePath, args, {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env }
      });
      this.child = child;
      const wsEndpoint = await new Promise((resolve, reject) => {
        let buf = "";
        const timer = setTimeout(() => reject(new BrowserError(ErrorCodes.INTERNAL, `内核 15s 内未就绪（未输出 DevTools ws 地址）：${buf.slice(0, 300)}`)), 15000);
        const onData = (d) => {
          buf += String(d);
          const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
          if (m) {
            clearTimeout(timer);
            resolve(m[1].trim());
          }
        };
        child.stdout?.on("data", onData);
        child.stderr?.on("data", onData);
        child.once("exit", (code2) => {
          clearTimeout(timer);
          reject(new BrowserError(ErrorCodes.INTERNAL, `内核进程提前退出（code ${code2}）：${buf.slice(0, 300)}`));
        });
        child.once("error", (e) => {
          clearTimeout(timer);
          reject(new BrowserError(ErrorCodes.INTERNAL, `无法启动内核：${String(e?.message ?? e).slice(0, 200)}`));
        });
      });
      browser = await chromium.connectOverCDP(wsEndpoint);
      server = { wsEndpoint: () => wsEndpoint, close: async () => {
        try {
          child.kill();
        } catch {}
      } };
    } else {
      server = await chromium.launchServer({
        executablePath: this.resolution.executablePath,
        headless,
        args: this.buildArgs(),
        handleSIGINT: false,
        handleSIGTERM: false,
        handleSIGHUP: false
      });
      browser = await chromium.connect(server.wsEndpoint());
    }
    this.server = server;
    this.browser = browser;
    this.generation++;
    const myGen = this.generation;
    browser.on("disconnected", () => {
      if (this.generation !== myGen)
        return;
      this.browser = undefined;
      this.server = undefined;
      try {
        this.child?.kill();
      } catch {}
      this.child = undefined;
      try {
        this.onDisconnected?.();
      } catch {}
    });
    this.info = {
      version: browser.version(),
      executablePath: this.resolution.executablePath,
      kind: this.resolution.kind,
      flavor: this.resolution.flavor,
      headless,
      wsEndpoint: server.wsEndpoint()
    };
  }
  async newContext() {
    await this.ensure();
    const vp = this.opts.viewport ?? { width: 1280, height: 800 };
    const context = await this.browser.newContext({
      viewport: vp,
      acceptDownloads: true
    });
    return context;
  }
  async newPage(context) {
    const page = await context.newPage();
    return page;
  }
  isAlive() {
    return !!this.browser?.isConnected?.();
  }
  async cdp(page) {
    return page.context().newCDPSession(page);
  }
  async close() {
    try {
      await this.browser?.close();
    } catch {}
    try {
      await this.server?.close?.();
    } catch {}
    this.browser = undefined;
    this.server = undefined;
    try {
      this.child?.kill();
    } catch {}
    this.child = undefined;
    if (this.savedEnv) {
      if (this.savedEnv.tmp === undefined)
        delete process.env.TMP;
      else
        process.env.TMP = this.savedEnv.tmp;
      if (this.savedEnv.temp === undefined)
        delete process.env.TEMP;
      else
        process.env.TEMP = this.savedEnv.temp;
      if (this.savedEnv.tmpdir === undefined)
        delete process.env.TMPDIR;
      else
        process.env.TMPDIR = this.savedEnv.tmpdir;
      this.savedEnv = undefined;
    }
    if (this.tempDir) {
      try {
        rmSync(this.tempDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      } catch {}
      this.tempDir = undefined;
    }
  }
}
function writeKernelInfo(info) {
  const p = paths();
  mkdirSync2(p.data, { recursive: true });
  writeFileSync(join3(p.data, "kernel.json"), JSON.stringify(info, null, 2));
}

// packages/daemon/src/session.ts
init_src();
init_snapshot();
init_steps();

// packages/daemon/src/screencast.ts
function createScreencast() {
  return { active: false, refCount: 0, seq: 0 };
}
function installScreencast(state, cdp, onFrame) {
  cdp.on("Page.screencastFrame", (e) => {
    const p = e.params ?? e;
    state.seq++;
    const frame = {
      data: String(p.data ?? ""),
      mime: "image/jpeg",
      ts: Date.now(),
      width: Number(p.metadata?.deviceWidth ?? 0),
      height: Number(p.metadata?.deviceHeight ?? 0),
      seq: state.seq
    };
    state.frame = frame;
    cdp.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
    try {
      onFrame?.(frame);
    } catch {}
  });
  let starting;
  const start = async (force = false) => {
    if (starting)
      return starting;
    if (state.active && !force)
      return;
    starting = (async () => {
      try {
        await cdp.send("Page.startScreencast", { format: "jpeg", quality: 55, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 });
        state.active = true;
        state.lastError = undefined;
      } catch (e) {
        state.active = false;
        state.lastError = String(e?.message ?? e);
      }
    })();
    try {
      await starting;
    } finally {
      starting = undefined;
    }
  };
  const stop = async () => {
    try {
      await cdp.send("Page.stopScreencast");
    } catch {}
    state.active = false;
  };
  return {
    async acquire() {
      state.refCount++;
      await start();
    },
    async release() {
      state.refCount = Math.max(0, state.refCount - 1);
      if (state.refCount === 0)
        await stop();
    },
    async ensureStarted(force = false) {
      await start(force);
    },
    isActive: () => state.active
  };
}

// packages/daemon/src/session.ts
init_policy();
init_paths();
import { join as join7 } from "node:path";
import { randomBytes } from "node:crypto";

// packages/daemon/src/session-ext.ts
init_src();
init_paths();
init_snapshot();
init_inject();
import { join as join6 } from "node:path";
import { existsSync as existsSyncImpl, unlinkSync as unlinkSyncImpl } from "node:fs";

// packages/daemon/src/read/extract.ts
var EXTRACT_TEXT_FN = String.raw`(sel) => {
  const root = sel ? findDeep(sel) : document.body;
  if (!root) return '';
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','SVG']);
  const BLOCK = new Set(['P','DIV','SECTION','ARTICLE','MAIN','HEADER','FOOTER','ASIDE','NAV','H1','H2','H3','H4','H5','H6','LI','TR','BLOCKQUOTE','PRE','DT','DD','FIGCAPTION','CAPTION','TABLE','UL','OL','DL','FORM','FIELDSET']);
  const out = [];
  const T = (text) => { if (text) out.push(text) };
  const walk = (node) => {
    if (node.nodeType === 3) { const t = node.nodeValue.replace(/\s+/g, ' '); if (t.trim()) T(t); return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (SKIP.has(tag)) return;
    const cs = getComputedStyle(node);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const block = BLOCK.has(tag);
    if (block) out.push('\n');
    const isBr = tag === 'BR';
    if (isBr) { out.push('\n'); return; }
    const kids = node.shadowRoot ? node.shadowRoot.childNodes : node.childNodes;
    for (const k of kids) walk(k);
    if (block) out.push('\n');
  };
  // selector support: __aib index is not available here in main world; accept a CSS selector string only
  const findDeep = () => null;
  walk(root);
  return out.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}`;
var EXTRACT_LINKS_FN = String.raw`(sel) => {
  const root = document.body;
  const out = [];
  const visit = (rootEl) => {
    const els = rootEl.querySelectorAll ? rootEl.querySelectorAll('a[href]') : [];
    for (const a of els) {
      const t = (a.innerText || a.getAttribute('aria-label') || a.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 100);
      const cs = getComputedStyle(a);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = a.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      out.push({ text: t || '(无文字)', href: a.href, target: a.getAttribute('target') || '' });
    }
    for (const el of rootEl.querySelectorAll ? rootEl.querySelectorAll('*') : []) if (el.shadowRoot) visit(el.shadowRoot);
  };
  visit(root);
  return out.slice(0, 300);
}`;
var EXTRACT_ARTICLES_FN = String.raw`() => {
  const candidates = [...document.querySelectorAll('article, main, [role="main"], .post, .content, .entry-content, .article')];
  const root = candidates.find(c => { const r = c.getBoundingClientRect(); return r.width > 200 && (c.innerText || '').length > 200 }) || document.body;
  const ps = [...root.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre')]
    .filter(el => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (el.innerText || '').trim().length > 0 })
    .map(el => ({ tag: el.tagName.toLowerCase(), text: el.innerText.trim().replace(/\s+/g, ' ') }));
  // 去重（嵌套元素内文本重复）
  const seen = new Set();
  return ps.filter(x => { const k = x.text.slice(0, 80); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 200);
}`;
function findInElements(elements, query, limit = 10) {
  const raw = query.trim();
  if (!raw)
    return [];
  let re;
  let terms;
  const m = raw.match(new RegExp("^/(.*)/([a-z]*)$"));
  if (m) {
    try {
      re = new RegExp(m[1], m[2].includes("i") ? m[2] : m[2] + "i");
    } catch {
      re = undefined;
    }
    terms = [];
  } else {
    terms = raw.toLowerCase().split(/\s+/).filter(Boolean);
  }
  const q = raw.toLowerCase();
  const scoreOf = (e) => {
    const name = (e.name || "").toLowerCase();
    const text = (e.text || "").toLowerCase();
    let score = 0;
    if (re) {
      if (re.test(e.name || "") || re.test(e.text || ""))
        score = 60;
      else if (re.test(text) || re.test(name))
        score = 40;
    } else if (terms.length) {
      const hay = name + " " + text;
      if (terms.every((t) => hay.includes(t))) {
        if (name === q)
          score = 100;
        else if (name.startsWith(q))
          score = 80;
        else if (name.includes(q))
          score = 60;
        else
          score = 45;
      } else if (terms.length === 1) {
        if (name === q)
          score = 100;
        else if (name.startsWith(q))
          score = 80;
        else if (name.includes(q))
          score = 60;
        else if (text.includes(q))
          score = 40;
      }
    }
    if (score && e.interactive)
      score += 10;
    if (score && e.role === "link")
      score += 5;
    return score;
  };
  const scored = elements.map((e) => ({ e, score: scoreOf(e) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
  return scored.map(({ e }) => ({
    ref: "@e" + (e.i + 1),
    role: e.role,
    name: e.name,
    context: e.isText && e.text ? e.text.replace(/s+/g, " ").slice(0, 120) : undefined
  }));
}
var EXTRACT_TABLES_FN = String.raw`() => {
  const out = [];
  const visible = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 };
  const cellText = (c) => (c.innerText || c.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const visit = (rootEl) => {
    for (const t of rootEl.querySelectorAll ? rootEl.querySelectorAll('table') : []) {
      if (!visible(t)) continue;
      const rows = [];
      const trs = t.querySelectorAll('tr');
      for (const tr of trs) {
        const cells = [...tr.querySelectorAll('th,td')].map(cellText);
        if (cells.some(x => x)) rows.push(cells);
        if (rows.length >= 200) break;
      }
      if (rows.length) {
        const cap = t.querySelector('caption');
        out.push({ rows, caption: cap ? cellText(cap) : '' });
      }
    }
    for (const el of rootEl.querySelectorAll ? rootEl.querySelectorAll('*') : []) if (el.shadowRoot) visit(el.shadowRoot);
  };
  visit(document.body);
  out.sort((a, b) => b.rows.length - a.rows.length);
  return out.slice(0, 10);
}`;
function formatTables(tables) {
  if (!tables?.length)
    return "（页面上没有可见的表格）";
  const parts = [];
  tables.forEach((t, i) => {
    const lines = [];
    lines.push(`## 表格 ${i + 1}${t.caption ? "：" + t.caption : ""}（${t.rows.length} 行）`);
    for (const row of t.rows)
      lines.push("| " + row.map((c2) => c2.replace(/\|/g, "|")).join(" | ") + " |");
    parts.push(lines.join(`
`));
  });
  return parts.join(`

`);
}

// packages/daemon/src/session-ext.ts
init_assert_core();

// packages/daemon/src/forms/form_fns.ts
var FORM_HELPERS = String.raw`
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const labelOf = (el) => {
    let t = '', src = ''
    if (el.labels && el.labels.length) { t = [...el.labels].map(l => (l.innerText || l.textContent || '')).join(' '); src = 'label' }
    if (!norm(t)) { const lb = el.getAttribute && el.getAttribute('aria-labelledby'); if (lb) { t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' '); if (norm(t)) src = 'aria-labelledby' } }
    if (!norm(t) && el.getAttribute) { const a = el.getAttribute('aria-label'); if (a && norm(a)) { t = a; src = 'aria-label' } }
    if (!norm(t)) { const ph = el.getAttribute && el.getAttribute('placeholder'); if (ph && norm(ph)) { t = ph; src = 'placeholder' } }
    if (!norm(t)) { const tit = el.getAttribute && el.getAttribute('title'); if (tit && norm(tit)) { t = tit; src = 'title' } }
    if (!norm(t)) { const nm = el.getAttribute && el.getAttribute('name'); if (nm && norm(nm)) { t = nm; src = 'name' } }
    if (!norm(t) && el.id) { t = el.id; src = 'id' }
    return { text: norm(t).replace(/[:：]\s*$/, ''), source: src }
  }
  const errorOf = (el) => {
    let err = ''
    try { if (el.willValidate && !el.checkValidity() && el.validationMessage) err = el.validationMessage } catch (e) { /* ignore */ }
    if (!err && el.getAttribute && el.getAttribute('aria-invalid') === 'true') {
      const ids = (el.getAttribute('aria-errormessage') || el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)
      const t = ids.map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || n.textContent || '').trim()).filter(Boolean).join(' ')
      if (t) err = t
    }
    return norm(err).slice(0, 200)
  }
  const isField = (el) => {
    const tag = el.tagName
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true
    if (tag === 'INPUT') { const t = String(el.type || 'text').toLowerCase(); return !['hidden', 'submit', 'button', 'reset', 'image', 'file'].includes(t) }
    return false
  }
`;
var FORMS_FN = String.raw`(mode) => {
${FORM_HELPERS}
  const fieldsOf = (root) => [...root.querySelectorAll('input,textarea,select')].filter(isField)
  const fieldOf = (el) => {
    const tag = String(el.tagName || '').toLowerCase()
    const type = tag === 'input' ? String(el.type || 'text').toLowerCase() : tag === 'select' ? 'select' : 'textarea'
    const lab = labelOf(el)
    let value
    if (type === 'checkbox' || type === 'radio') value = !!el.checked
    else if (type === 'password') value = el.value ? '••••' : ''
    else if (tag === 'select') value = el.multiple ? [...el.selectedOptions].map(o => o.value) : (el.value || '')
    else value = String(el.value ?? (el.isContentEditable ? el.innerText : '') ?? '').slice(0, 200)
    const options = tag === 'select' ? [...el.options].slice(0, 60).map(o => ({ value: o.value, label: (o.label || o.textContent || '').trim(), selected: o.selected })) : undefined
    const invalid = (() => { try { return (el.willValidate && !el.checkValidity()) || (el.getAttribute && el.getAttribute('aria-invalid') === 'true') } catch (e) { return false } })()
    const err = errorOf(el)
    return {
      tag, type, name: el.getAttribute('name') || undefined, id: el.id || undefined,
      label: lab.text || undefined, labelSource: lab.source || undefined,
      placeholder: el.getAttribute('placeholder') || undefined,
      required: !!el.required, disabled: !!el.disabled, readonly: !!el.readOnly,
      value, checked: type === 'checkbox' || type === 'radio' ? !!el.checked : undefined,
      options, invalid, error: err || undefined, password: type === 'password',
    }
  }
  const submitOf = (form) => {
    const b = form.querySelector('button[type=submit],input[type=submit],button:not([type])')
    if (!b || !isVisible(b)) return undefined
    return { text: norm(b.innerText || b.value || b.getAttribute('aria-label') || '').slice(0, 60), disabled: !!b.disabled }
  }
  const forms = [...document.forms]
  const out = []
  const build = (idx, form, fields, synthetic) => {
    const visible = fields.filter(isVisible)
    const errs = []
    if (form) {
      for (const n of form.querySelectorAll('[role=alert],[role=alertdialog],[aria-live=assertive],[aria-live=polite]')) {
        if (!isVisible(n)) continue
        const t = norm(n.innerText || ''); if (t) errs.push(t.slice(0, 200))
      }
    }
    const sub = form ? submitOf(form) : undefined
    return { index: idx, name: form ? (form.getAttribute('name') || form.id || undefined) : undefined, action: form ? (form.getAttribute('action') || '') : '', method: form ? (form.getAttribute('method') || 'get') : '', synthetic: !!synthetic, fields: visible.map(fieldOf), ...(sub ? { submit: sub } : {}), errors: errs.slice(0, 10) }
  }
  forms.forEach((form, i) => out.push(build(i, form, fieldsOf(form), false)))
  // 不在 <form> 里的可见字段（SPA 常见）：合成为一个 synthetic 表单
  const orphans = [...document.querySelectorAll('input,textarea,select')].filter(el => isField(el) && !el.form && !(el.closest && el.closest('form')) && isVisible(el))
  if (orphans.length) out.push(build(forms.length, null, orphans, true))
  // 信号
  const allFields = out.flatMap(f => f.fields)
  const loginWall = allFields.some(x => x.password)
  const otp = allFields.some(x => {
    const s = [x.name, x.id, x.label, x.placeholder].filter(Boolean).join(' ').toLowerCase()
    return x.type === 'one-time-code' || x.placeholder === 'one-time-code' || /验证码|校验码|动态码|otp|one-time|verification code|sms code|2fa/.test(s)
  })
  let captcha = false
  try { captcha = !!document.querySelector('iframe[src*="captcha" i],iframe[src*="hcaptcha" i],iframe[src*="turnstile" i],.g-recaptcha,.h-captcha,[class*="captcha" i],[id*="captcha" i]') } catch (e) { /* ignore */ }
  const cookieBanner = (() => {
    const all = [...document.querySelectorAll('div,section,aside,dialog,footer')].filter(el => {
      if (!isVisible(el)) return false
      const cs = getComputedStyle(el)
      if (cs.position !== 'fixed' && cs.position !== 'sticky' && !/cookie|隐私|privacy/i.test(el.id || '') && !/cookie|consent|privacy/i.test(el.getAttribute('class') || '')) return false
      const t = (el.innerText || '').toLowerCase()
      return t.length > 0 && t.length < 2000 && /cookie|隐私|privacy|同意|consent|接受|accept/.test(t)
    })
    for (const el of all) {
      const btns = [...el.querySelectorAll('button,a,[role=button]')].filter(isVisible).slice(0, 8).map(b => {
        const t = norm(b.innerText || b.getAttribute('aria-label') || '').slice(0, 60)
        const act = /接受|同意|allow|accept|ok/i.test(t) ? 'accept' : /必要|essential|reject|拒绝|decline/i.test(t) ? 'necessary' : 'other'
        return { text: t, action: act }
      })
      if (btns.length) return { text: norm(el.innerText || '').slice(0, 160), buttons: btns }
    }
    return null
  })()
  const hints = []
  if (loginWall) hints.push('登录墙：表单含密码框（可考虑 browser_handoff）')
  if (otp) hints.push('需要一次性验证码（OTP）')
  if (captcha) hints.push('检测到人机验证（captcha）')
  if (cookieBanner) hints.push('存在 Cookie 同意条（只提示，不会自动点击；请自行决定是否点击）')
  const result = { url: location.href, forms: out, signals: { loginWall, otp, captcha, cookieBanner }, hints }
  if (mode === 'validate') {
    const invalid = []
    for (const f of out) for (const x of f.fields) if (x.invalid || x.error) invalid.push({ label: x.label || x.name || x.placeholder || '(无名)', name: x.name, message: x.error || '(invalid)' })
    const formErrors = out.flatMap(f => f.errors)
    return { ...result, ok: invalid.length === 0 && formErrors.length === 0, invalid: invalid.slice(0, 50), formErrors: formErrors.slice(0, 20) }
  }
  return result
}`;
var FORM_POINTERS_FN = String.raw`() => {
${FORM_HELPERS}
  const forms = [...document.forms]
  const list = []
  const add = (root) => { for (const el of root.querySelectorAll('input,textarea,select')) if (isField(el) && isVisible(el)) list.push(el) }
  for (const form of forms) add(form)
  const orphanRoot = { querySelectorAll: (s) => [...document.querySelectorAll(s)].filter(el => isField(el) && !el.form && !(el.closest && el.closest('form')) && isVisible(el)) }
  add(orphanRoot)
  window.__aibf = list
  return list.map((el) => ({ label: labelOf(el).text, name: el.getAttribute('name') || '', id: el.id || '', type: el.tagName === 'INPUT' ? String(el.type || 'text').toLowerCase() : el.tagName.toLowerCase(), tag: el.tagName.toLowerCase() }))
}`;
var EXTRACT_JSONLD_FN = String.raw`() => {
  const out = []; let invalid = 0
  for (const s of document.querySelectorAll('script[type="application/ld+json" i]')) {
    const raw = (s.textContent || '').trim(); if (!raw) continue
    try {
      const j = JSON.parse(raw)
      const push = (x) => { if (x && typeof x === 'object') out.push(x) }
      if (Array.isArray(j)) j.forEach(push)
      else if (j && Array.isArray(j['@graph'])) { push(j); j['@graph'].forEach(push) }
      else push(j)
    } catch (e) { invalid++ }
  }
  return { items: out.slice(0, 50), invalid }
}`;
var EXTRACT_META_FN = String.raw`() => {
  const m = (sel, attr) => { const el = document.querySelector(sel); return el ? (el.getAttribute(attr) || '') : '' }
  const og = {}, twitter = {}
  for (const el of document.querySelectorAll('meta[property^="og:"]')) og[el.getAttribute('property').slice(3)] = (el.getAttribute('content') || '').slice(0, 500)
  for (const el of document.querySelectorAll('meta[name^="twitter:"]')) twitter[el.getAttribute('name').slice(8)] = (el.getAttribute('content') || '').slice(0, 500)
  const alternates = []
  for (const el of document.querySelectorAll('link[rel="alternate"]')) alternates.push({ hreflang: el.getAttribute('hreflang') || '', href: el.getAttribute('href') || '', type: el.getAttribute('type') || '' })
  const icons = []
  for (const el of document.querySelectorAll('link[rel~="icon"]')) icons.push({ rel: el.getAttribute('rel') || '', href: el.getAttribute('href') || '', sizes: el.getAttribute('sizes') || '' })
  const canonical = m('link[rel="canonical"]', 'href')
  return {
    title: (document.title || '').slice(0, 300), description: m('meta[name="description"]', 'content').slice(0, 500),
    canonical: canonical ? (() => { try { return new URL(canonical, location.href).href } catch (e) { return canonical } })() : '',
    lang: document.documentElement.getAttribute('lang') || '', viewport: m('meta[name="viewport"]', 'content'),
    og, twitter, alternates: alternates.slice(0, 20), icons: icons.slice(0, 10),
  }
}`;
var EXTRACT_FEEDS_FN = String.raw`() => {
  const out = []
  for (const el of document.querySelectorAll('link[rel="alternate"]')) {
    const type = (el.getAttribute('type') || '').toLowerCase()
    if (/rss|atom|json|xml/.test(type) || /feed/i.test(el.getAttribute('href') || '')) out.push({ href: el.getAttribute('href') || '', type, title: el.getAttribute('title') || '' })
  }
  return out.slice(0, 30)
}`;
var EXTRACT_FIELDS_FN = String.raw`(spec) => {
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  const root = spec.within ? document.querySelector(spec.within) : document
  if (!root) return { ok: false, reason: 'within not found' }
  const fields = spec.fields || {}
  const names = Object.keys(fields)
  const cols = {}
  let n = 0
  for (const name of names) {
    const f = fields[name] || {}
    let els = []
    try { els = [...root.querySelectorAll(f.selector)] } catch (e) { return { ok: false, reason: 'bad selector: ' + name, field: name } }
    const vals = []
    for (const el of els) {
      let v = ''
      if (!f.attr || f.attr === 'text') v = norm(el.innerText || el.textContent || '')
      else if (f.attr === 'href' || f.attr === 'src') { const a = el.getAttribute(f.attr); v = a ? (() => { try { return new URL(a, location.href).href } catch (e) { return a } })() : '' }
      else v = el.getAttribute(f.attr) || ''
      if (f.regex) {
        try {
          // 支持 /pattern/flags 与裸 pattern 两种写法
          const rs = String(f.regex); const rp = rs.match(/^\/(.+)\/([a-z]*)$/);
          const re = rp ? new RegExp(rp[1], rp[2]) : new RegExp(rs)
          const mm = v.match(re); v = mm ? (mm[1] !== undefined ? mm[1] : mm[0]) : ''
        } catch (e) { /* bad regex: keep raw */ }
      }
      vals.push(v.slice(0, 2048))
    }
    cols[name] = vals
    if (vals.length > n) n = vals.length
  }
  const rows = []
  for (let i = 0; i < n; i++) {
    const r = {}
    for (const name of names) { r[name] = cols[name][i] !== undefined ? cols[name][i] : null }
    rows.push(r)
  }
  return { ok: true, rows, counts: Object.fromEntries(names.map(n => [n, cols[n].length])) }
}`;

// packages/daemon/src/session-ext.ts
function assertHttpUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new BrowserError(ErrorCodes.BAD_PARAMS, `不是合法的 URL：${url}`);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `只允许 http/https，拒结 ${u.protocol}`);
}
function sleep2(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function truncateBytes(text, budget) {
  const total = Buffer.byteLength(text, "utf8");
  if (total <= budget)
    return { text, truncated: false };
  const buf = Buffer.from(text, "utf8");
  let end = budget;
  while (end > 0 && (buf[end] & 192) === 128)
    end--;
  return { text: buf.subarray(0, end).toString("utf8"), truncated: true };
}
var SHOT_FIND_DECL = FIND_BY_INDEX_FN.trim().replace(/^\(idx\)\s*=>/, "function(idx)");
async function annotateSnapshot(tab2) {
  const snap = tab2.snapshot;
  if (!snap)
    return async () => {};
  const mainFrameId = snap.frames?.find((f) => f.depth === 0)?.frameId;
  const mainItems = [...snap.refs.values()].filter((e) => e.rect && e.frameId === mainFrameId && e.rect.w > 0 && e.rect.h > 0).slice(0, 200).map((e) => ({ ref: e.ref, x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h }));
  const oopifByKey = new Map;
  for (const e of snap.refs.values()) {
    if (!e.frameKey || !e.rect || !(e.rect.w > 0))
      continue;
    const arr = oopifByKey.get(e.frameKey) ?? [];
    arr.push({ ref: e.ref, x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h });
    oopifByKey.set(e.frameKey, arr);
  }
  const drawIn = async (evalFn, items) => {
    await evalFn((items) => {
      const old = document.getElementById("__aib_ann");
      if (old)
        old.remove();
      const root = document.createElement("div");
      root.id = "__aib_ann";
      root.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
      for (const it of items) {
        const box = document.createElement("div");
        box.style.cssText = `position:absolute;left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;border:2px solid #ff2d55;box-sizing:border-box;border-radius:2px;`;
        const tag = document.createElement("span");
        tag.textContent = it.ref.replace("@", "");
        tag.style.cssText = "position:absolute;left:-2px;top:-16px;background:#ff2d55;color:#fff;font:bold 11px/14px sans-serif;padding:0 3px;border-radius:2px;white-space:nowrap;";
        box.appendChild(tag);
        root.appendChild(box);
      }
      document.documentElement.appendChild(root);
    }, items);
  };
  try {
    if (mainItems.length)
      await drawIn(tab2.page.evaluate.bind(tab2.page), mainItems);
  } catch {}
  const cleaned = [];
  try {
    await Promise.resolve().then(() => init_oopif());
    for (const f of tab2.page.frames()) {
      if (f === tab2.page.mainFrame())
        continue;
      const items = oopifByKey.get(frameKey(f));
      if (!items?.length)
        continue;
      await drawIn(f.evaluate.bind(f), items).catch(() => {});
      cleaned.push(async () => {
        try {
          await f.evaluate(() => {
            const el = document.getElementById("__aib_ann");
            if (el)
              el.remove();
          });
        } catch {}
      });
    }
  } catch {}
  return async () => {
    try {
      await tab2.page.evaluate(() => {
        const el = document.getElementById("__aib_ann");
        if (el)
          el.remove();
      });
    } catch {}
    for (const c2 of cleaned)
      await c2().catch(() => {});
  };
}
function installSessionExt(SessionManager) {
  const proto = SessionManager.prototype;
  proto.read = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const mode = opts2.mode ?? "text";
    const frameId = (await tab2.cdp.send("Page.getFrameTree")).frameTree.frame.id;
    const world = (await tab2.cdp.send("Page.createIsolatedWorld", { frameId, worldName: "dsh-aib-read" })).executionContextId;
    let value = "";
    if (mode === "links") {
      const r = await tab2.cdp.send("Runtime.evaluate", { contextId: world, expression: `(${EXTRACT_LINKS_FN})()`, returnByValue: true });
      const links = r.result?.value ?? [];
      value = links.map((l) => `- ${l.text} → ${l.href}${l.target === "_blank" ? " [new]" : ""}`).join(`
`);
    } else if (mode === "articles") {
      const r = await tab2.cdp.send("Runtime.evaluate", { contextId: world, expression: `(${EXTRACT_ARTICLES_FN})()`, returnByValue: true });
      const items = r.result?.value ?? [];
      value = items.map((x) => x.tag.startsWith("h") ? `
## ${x.text}` : x.text).join(`
`).trim();
    } else if (mode === "tables") {
      const r = await tab2.cdp.send("Runtime.evaluate", { contextId: world, expression: `(${EXTRACT_TABLES_FN})()`, returnByValue: true });
      value = formatTables(r.result?.value ?? []);
    } else if (opts2.ref) {
      const steps = await Promise.resolve().then(() => (init_steps(), {}));
      const { entry, worldId } = await resolveRef(tab2, opts2.ref);
      const decl = FIND_BY_INDEX_FN.trim().replace(/^\(idx(?:,\s*gen)?\)\s*=>/, "function(idx, gen)");
      const res = await tab2.cdp.send("Runtime.callFunctionOn", {
        functionDeclaration: decl,
        executionContextId: worldId,
        arguments: [{ value: entry.idx }, { value: tab2.snapshot?.gen ?? 0 }],
        returnByValue: false
      });
      const objectId = res?.result?.objectId;
      if (!objectId)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `${opts2.ref} 已不在页面上；请重新 snapshot`);
      const txt = await tab2.cdp.send("Runtime.callFunctionOn", {
        objectId,
        functionDeclaration: `function(){ return (this.innerText || this.textContent || '').trim(); }`,
        returnByValue: true
      });
      value = String(txt?.result?.value ?? "");
    } else {
      const r = await tab2.cdp.send("Runtime.evaluate", { contextId: world, expression: `(${EXTRACT_TEXT_FN})()`, returnByValue: true });
      value = String(r.result?.value ?? "");
    }
    const { text, truncated } = truncateBytes(value, opts2.budget ?? 8000);
    s2.toolCalls++;
    return { url: tab2.page.url(), text, truncated, bytes: Buffer.byteLength(text, "utf8") };
  };
  proto.find = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const snap = tab2.snapshot ?? await this.observe(s2, tab2, "full");
    const { elements } = await collectPageModel({ page: tab2.page, cdp: tab2.cdp, tab: tab2.id, sid: snap.sid, detail: "full" }, { stamp: false });
    const idxToRef = new Map;
    for (const [ref, entry] of snap.refs)
      idxToRef.set((entry.frameKey ?? entry.frameId) + "\x00" + entry.idx, ref);
    const withRefs = elements.map((e, k) => ({ ...e, ref: idxToRef.get((e.frameKey ?? e.frameId) + "\x00" + e.i) ?? `@e${e.i + 1}` }));
    const matches = findInElements(withRefs, opts2.query, opts2.limit ?? 10);
    s2.toolCalls++;
    return { query: opts2.query, matches, sid: snap.sid };
  };
  proto.shot = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const dir = paths().shots;
    ensureDir(dir);
    const jpegish = typeof opts2.quality === "number";
    const out = join6(dir, `shot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${jpegish ? "jpg" : "png"}`);
    let restore;
    if (opts2.annotate) {
      restore = await annotateSnapshot(tab2);
    }
    let restoreGrid;
    if (opts2.grid)
      restoreGrid = await drawGrid(tab2);
    try {
      return await takeShot(tab2, out, opts2, s2);
    } finally {
      if (restoreGrid)
        await restoreGrid().catch(() => {});
      if (restore)
        await restore().catch(() => {});
    }
  };
  async function takeShot(tab2, out, opts2, s2) {
    const shotOpts = { path: out };
    if (typeof opts2.quality === "number") {
      shotOpts.type = "jpeg";
      shotOpts.quality = Math.max(10, Math.min(100, Math.round(opts2.quality)));
    }
    let zoomClip;
    if (opts2.zoom) {
      const z = typeof opts2.zoom === "object" ? opts2.zoom : undefined;
      const scale = typeof opts2.zoom === "number" ? Math.max(1, Math.min(4, opts2.zoom)) : 1;
      const clip = z ? { x: z.x, y: z.y, width: z.w, height: z.h } : undefined;
      if (clip)
        zoomClip = { ...clip, scale };
    }
    if (opts2.ref) {
      const steps = await Promise.resolve().then(() => (init_steps(), {}));
      const res = await resolveRef(tab2, opts2.ref);
      let clip;
      if (res.oopif) {
        const pt = await oopifPoint(res.oopif);
        const box = await res.oopif.handle.boundingBox().catch(() => null);
        if (!pt || !box)
          throw new BrowserError(ErrorCodes.NOT_FOUND, `${opts2.ref} 不可见，无法截图`);
        clip = { x: pt.x - box.width / 2 + (await pageScroll(tab2)).x, y: pt.y - box.height / 2 + (await pageScroll(tab2)).y, width: box.width, height: box.height };
      } else {
        const objectId = await getObjectId(tab2, res.entry, res.worldId);
        const rect = await tab2.cdp.send("Runtime.callFunctionOn", {
          objectId,
          functionDeclaration: `function(){ const r = this.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; }`,
          returnByValue: true
        });
        clip = rect.result?.value;
      }
      if (!clip?.width)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `${opts2.ref} 不可见，无法截图`);
      shotOpts.clip = clip;
      await tab2.page.screenshot(shotOpts);
      s2.toolCalls++;
      return { path: out, width: Math.round(clip.width), height: Math.round(clip.height) };
    }
    if (opts2.clip) {
      const c2 = opts2.clip;
      shotOpts.clip = { x: Number(c2.x) || 0, y: Number(c2.y) || 0, width: Math.max(1, Number(c2.w) || 1), height: Math.max(1, Number(c2.h) || 1) };
      await tab2.page.screenshot(shotOpts);
      s2.toolCalls++;
      return { path: out, width: Math.round(shotOpts.clip.width), height: Math.round(shotOpts.clip.height) };
    }
    if (zoomClip) {
      const b64 = await cdpScreenshot(tab2, { x: zoomClip.x, y: zoomClip.y, width: zoomClip.width, height: zoomClip.height, scale: zoomClip.scale });
      const { writeFileSync } = await import("node:fs");
      writeFileSync(out, Buffer.from(b64, "base64"));
      s2.toolCalls++;
      return { path: out, width: Math.round(zoomClip.width * zoomClip.scale), height: Math.round(zoomClip.height * zoomClip.scale) };
    }
    shotOpts.fullPage = !!opts2.fullPage;
    await tab2.page.screenshot(shotOpts);
    const vp = tab2.page.viewportSize?.() ?? { width: 0, height: 0 };
    s2.toolCalls++;
    return { path: out, width: vp.width, height: vp.height };
  }
  async function pageScroll(tab2) {
    try {
      return await tab2.page.evaluate(() => ({ x: window.scrollX || 0, y: window.scrollY || 0 }));
    } catch {
      return { x: 0, y: 0 };
    }
  }
  async function cdpScreenshot(tab2, clip) {
    const r = await tab2.cdp.send("Page.captureScreenshot", { format: "png", clip });
    return String(r?.data ?? "");
  }
  async function drawGrid(tab2) {
    try {
      await tab2.page.evaluate(() => {
        const old = document.getElementById("__aib_grid");
        if (old)
          old.remove();
        const root = document.createElement("div");
        root.id = "__aib_grid";
        const w = innerWidth, h = innerHeight;
        root.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646;font:10px/12px monospace;color:#fff;";
        for (let i = 1;i < 10; i++) {
          const v = document.createElement("div");
          v.style.cssText = `position:absolute;left:${w * i / 10}px;top:0;width:1px;height:100%;background:rgba(255,255,255,.35)`;
          root.appendChild(v);
          const hl = document.createElement("div");
          hl.textContent = String(Math.round(w * i / 10));
          hl.style.cssText = `position:absolute;left:${w * i / 10 + 2}px;top:2px;background:rgba(0,0,0,.6);padding:0 2px`;
          root.appendChild(hl);
          const hz = document.createElement("div");
          hz.style.cssText = `position:absolute;left:0;top:${h * i / 10}px;width:100%;height:1px;background:rgba(255,255,255,.35)`;
          root.appendChild(hz);
          const vt = document.createElement("div");
          vt.textContent = String(Math.round(h * i / 10));
          vt.style.cssText = `position:absolute;left:2px;top:${h * i / 10 + 2}px;background:rgba(0,0,0,.6);padding:0 2px`;
          root.appendChild(vt);
        }
        document.documentElement.appendChild(root);
      });
    } catch {}
    return async () => {
      try {
        await tab2.page.evaluate(() => {
          const el = document.getElementById("__aib_grid");
          if (el)
            el.remove();
        });
      } catch {}
    };
  }
  proto.wait = async function(sessionId, opts) {
    const s = await this.ensure(sessionId);
    const tab = this.tab(s, opts.tab);
    const t0 = Date.now();
    const deadline = t0 + (opts.timeoutMs ?? 1e4);
    const urlMatch = (target, pattern) => {
      if (!pattern)
        return true;
      const m = pattern.match(/^\/(.+)\/([dgimsuvy]*)$/);
      if (m) {
        try {
          return new RegExp(m[1], m[2].includes("i") ? m[2] : m[2] + "i").test(target);
        } catch {
          return false;
        }
      }
      if (pattern.includes("*")) {
        const re = new RegExp("^" + pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
        return re.test(target);
      }
      return target === pattern || target.includes(pattern);
    };
    while (Date.now() < deadline) {
      if (opts.for === "load") {
        const ready = await tab.page.evaluate(() => document.readyState).catch(() => "loading");
        if (ready === "complete")
          return { ok: true, elapsedMs: Date.now() - t0 };
      } else if (opts.for === "idle") {
        await sleep2(300);
        return { ok: true, elapsedMs: Date.now() - t0 };
      } else if (opts.for === "network") {
        const ok2 = await this.waitNetworkIdle(tab, 300, Math.max(200, deadline - Date.now()));
        return { ok: ok2, elapsedMs: Date.now() - t0 };
      } else if (opts.for === "text") {
        const has = await tab.page.evaluate((t) => (document.body?.innerText ?? "").includes(t), opts.text ?? "").catch(() => false);
        if (has)
          return { ok: true, elapsedMs: Date.now() - t0 };
      } else if (opts.for === "ref" || opts.for === "gone") {
        await this.observe(s, tab, "outline");
        const exists = !!tab.snapshot?.refs.get(opts.ref ?? "");
        if (opts.for === "ref" ? exists : !exists)
          return { ok: true, elapsedMs: Date.now() - t0 };
      } else if (opts.for === "selector") {
        const sel = String(opts.selector ?? "");
        if (!sel)
          throw new BrowserError(ErrorCodes.BAD_PARAMS, "wait selector 需要 selector 参数");
        const ok2 = await tab.page.evaluate((s2) => {
          try {
            return !!document.querySelector(s2);
          } catch {
            return false;
          }
        }, sel).catch(() => false);
        if (ok2)
          return { ok: true, elapsedMs: Date.now() - t0 };
      } else if (opts.for === "url") {
        const cur = tab.page.url();
        if (urlMatch(cur, String(opts.url ?? "")))
          return { ok: true, elapsedMs: Date.now() - t0, url: cur };
      } else if (opts.for === "js") {
        const code = String(opts.js ?? "");
        if (!code)
          throw new BrowserError(ErrorCodes.BAD_PARAMS, "wait js 需要 js 参数（表达式）");
        const ok = await tab.page.evaluate((c) => {
          try {
            return !!eval(c);
          } catch {
            return false;
          }
        }, code).catch(() => false);
        if (ok)
          return { ok: true, elapsedMs: Date.now() - t0 };
      } else if (opts.for === "response") {
        const pat = String(opts.url ?? "");
        let hit;
        for (const r of tab.net.order) {
          if (!urlMatch(r.url, pat))
            continue;
          if (opts.status !== undefined && r.status !== opts.status)
            continue;
          if (opts.minStatus !== undefined && !(typeof r.status === "number" && r.status >= opts.minStatus))
            continue;
          hit = r;
        }
        if (hit)
          return { ok: true, elapsedMs: Date.now() - t0, url: hit.url, status: hit.status ?? 0 };
      }
      await sleep2(150);
    }
    return { ok: false, elapsedMs: Date.now() - t0 };
  };
  proto.evalPage = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    if (!opts2.approved) {
      await Promise.resolve().then(() => init_policy());
      const hit = checkSensitive({ type: "eval", code: opts2.code });
      if (hit) {
        const r = await this.requestConfirm(s2, hit, 0, { type: "eval", code: opts2.code });
        if (!r.approved) {
          tab2.journal.push("action", `confirm denied: eval ${String(opts2.code).slice(0, 40)}`);
          return { status: "needs_confirmation", confirm: r.confirm ?? { requestId: "", stepIndex: 0, type: "eval", summary: hit.summary, rule: hit.rule, remembered: r.auto } };
        }
        tab2.journal.push("action", "confirm approved: eval");
      }
    }
    const res = await tab2.cdp.send("Runtime.evaluate", { expression: opts2.code, returnByValue: true, userGesture: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new BrowserError(ErrorCodes.INTERNAL, `页面脚本异常：${res.exceptionDetails.exception?.description ?? res.exceptionDetails.text}`);
    }
    let v = res.result?.value;
    if (typeof v === "string" && v.length > 4000)
      v = v.slice(0, 4000) + "…(截断)";
    s2.toolCalls++;
    return { value: v };
  };
  proto.consoleLog = function(sessionId2, opts2) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return { items: [], total: 0, cursor: 0 };
    const tab2 = this.tab(s2, opts2.tab);
    const since = Number(opts2.since ?? 0);
    const levels = opts2.level ? String(opts2.level).split(",").map((x) => x.trim()).filter(Boolean) : undefined;
    const list = tab2.journal.consoleEntries;
    let items = list.filter((e) => e.seq > since);
    if (levels?.length)
      items = items.filter((e) => levels.includes(e.level));
    const total = items.length;
    const limit = Math.max(1, Math.min(Number(opts2.limit ?? 30) || 30, 200));
    items = items.slice(-limit);
    const cursor = list.length ? list[list.length - 1].seq : since;
    if (opts2.clear)
      tab2.journal.consoleEntries.length = 0;
    return { items, total, cursor };
  };
  proto.pdf = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const dir = paths().shots;
    ensureDir(dir);
    const out = opts2.path && /^[\w./\\:-]+$/.test(opts2.path) ? String(opts2.path) : join6(dir, `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
    const params = { printBackground: opts2.printBackground !== false, landscape: !!opts2.landscape };
    if (opts2.format)
      params.paperWidth = paperSize(opts2.format).w;
    if (opts2.format)
      params.paperHeight = paperSize(opts2.format).h;
    if (typeof opts2.scale === "number")
      params.scale = Math.max(0.1, Math.min(2, opts2.scale));
    let data;
    try {
      const r = await tab2.cdp.send("Page.printToPDF", params);
      data = String(r?.data ?? "");
    } catch (e) {
      throw new BrowserError(ErrorCodes.INTERNAL, `PDF 导出失败：${String(e?.message ?? e).slice(0, 200)}（需无头内核；有头模式不可用）`);
    }
    if (!data)
      throw new BrowserError(ErrorCodes.INTERNAL, "PDF 导出失败：Page.printToPDF 没返回数据");
    const buf = Buffer.from(data, "base64");
    const { writeFileSync } = await import("node:fs");
    writeFileSync(out, buf);
    s2.toolCalls++;
    return { path: out, bytes: buf.length };
  };
  function paperSize(format) {
    const f = String(format).toUpperCase();
    if (f === "A3")
      return { w: 11.7, h: 16.5 };
    if (f === "A5")
      return { w: 5.8, h: 8.3 };
    if (f === "LETTER")
      return { w: 8.5, h: 11 };
    if (f === "LEGAL")
      return { w: 8.5, h: 14 };
    if (f === "A4")
      return { w: 8.27, h: 11.7 };
    return { w: 8.27, h: 11.7 };
  }
  proto.axTree = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    try {
      await tab2.cdp.send("Accessibility.enable");
    } catch {}
    const r = await tab2.cdp.send("Accessibility.getFullAXTree");
    const nodes = r?.nodes ?? [];
    const byId = new Map;
    for (const n of nodes)
      byId.set(n.nodeId, n);
    const lines = [];
    const maxLines = Math.max(10, Math.min(Number(opts2.maxLines ?? 300) || 300, 1000));
    const walk = (node, depth) => {
      if (!node || lines.length >= maxLines)
        return;
      const role = String(node.role?.value ?? "");
      const name = String(node.name?.value ?? "").replace(/\s+/g, " ").slice(0, 100);
      const skip = node.ignored || role === "InlineTextBox" || role === "none" || role === "generic" && !name;
      if (skip) {
        for (const cid of node.childIds ?? [])
          walk(byId.get(cid), depth);
        return;
      }
      const props = [];
      for (const p of node.properties ?? []) {
        const k = String(p.name ?? "");
        const v = p.value?.value;
        if (k === "checked" || k === "disabled" || k === "expanded" || k === "selected" || k === "required" || k === "focusable") {
          if (v && v !== "false" && v !== "undefined")
            props.push(`${k}=${v}`);
        } else if (k === "level" && v !== undefined)
          props.push(`level=${v}`);
      }
      lines.push(" ".repeat(depth * 2) + role + (name ? ` "${name}"` : "") + (props.length ? " [" + props.join(" ") + "]" : ""));
      for (const cid of node.childIds ?? [])
        walk(byId.get(cid), depth + 1);
    };
    for (const n of nodes)
      if (!n.parentId)
        walk(n, 0);
    if (!lines.length) {
      for (const n of nodes.slice(0, maxLines))
        walk(n, 0);
    }
    const tr = truncateBytes(lines.join(`
`), Number(opts2.budget ?? 8000) || 8000);
    const text = tr.text;
    s2.toolCalls++;
    return { text, lines: lines.length, truncated: lines.length >= maxLines || tr.truncated, nodeCount: nodes.length };
  };
  proto.net = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const op = opts2.op ?? "list";
    if (op === "block" || op === "unblock" || op === "clear") {
      if ((op === "block" || op === "unblock") && !opts2.pattern)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "需要 pattern（URL 子串）");
      await Promise.resolve();
      await setBlockPattern(tab2.cdp, tab2.net, op, opts2.pattern);
      s2.toolCalls++;
      return { text: `拦截规则：${tab2.net.blocked.length ? tab2.net.blocked.join(", ") : "（无）"}` };
    }
    const journalMod = await Promise.resolve().then(() => ({}));
    if (op === "mock") {
      if (!opts2.pattern)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "mock 需要 pattern（URL 子串、* 通配或 /正则/）");
      const rule = { pattern: String(opts2.pattern), status: opts2.status, headers: opts2.headers, body: opts2.body, delayMs: opts2.delay_ms };
      const idx = tab2.net.mock.findIndex((m) => m.pattern === rule.pattern);
      if (idx >= 0) {
        tab2.net.mock[idx] = rule;
      } else {
        tab2.net.mock.push(rule);
      }
      await syncFetch(tab2.cdp, tab2.net);
      tab2.journal.push("action", `net mock ${rule.pattern} → ${rule.status ?? 200}`);
      s2.toolCalls++;
      return { text: `mock 规则（${tab2.net.mock.length}）：
` + tab2.net.mock.map((m) => `- ${m.pattern} → ${m.status ?? 200}${m.body ? " " + String(m.body).slice(0, 80) : ""}`).join(`
`) };
    }
    if (op === "unmock") {
      if (!opts2.pattern)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "unmock 需要 pattern");
      tab2.net.mock = tab2.net.mock.filter((m) => m.pattern !== opts2.pattern);
      await syncFetch(tab2.cdp, tab2.net);
      s2.toolCalls++;
      return { text: `mock 规则（${tab2.net.mock.length}）：${tab2.net.mock.map((m) => m.pattern).join(", ") || "（无）"}` };
    }
    if (op === "mock-clear") {
      tab2.net.mock = [];
      await syncFetch(tab2.cdp, tab2.net);
      s2.toolCalls++;
      return { text: "已清空所有 mock 规则" };
    }
    if (op === "rewrite") {
      if (!opts2.pattern || !opts2.url)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "rewrite 需要 pattern 与 url");
      const idx = tab2.net.rewrite.findIndex((r) => r.pattern === opts2.pattern);
      if (idx >= 0) {
        tab2.net.rewrite[idx] = { pattern: String(opts2.pattern), url: String(opts2.url) };
      } else {
        tab2.net.rewrite.push({ pattern: String(opts2.pattern), url: String(opts2.url) });
      }
      await syncFetch(tab2.cdp, tab2.net);
      tab2.journal.push("action", `net rewrite ${opts2.pattern} → ${opts2.url}`);
      s2.toolCalls++;
      return { text: `rewrite 规则（${tab2.net.rewrite.length}）：
` + tab2.net.rewrite.map((r) => `- ${r.pattern} → ${r.url}`).join(`
`) };
    }
    if (op === "rewrite-clear") {
      tab2.net.rewrite = [];
      await syncFetch(tab2.cdp, tab2.net);
      s2.toolCalls++;
      return { text: "已清空所有 rewrite 规则" };
    }
    if (op === "detail") {
      const id = String(opts2.id ?? "");
      if (!id)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "detail 需要 id（browser_net list 里的请求 id 可用 seq；也可用序号）");
      let req = tab2.net.requests.get(id);
      if (!req) {
        const n = Number(id);
        if (Number.isFinite(n))
          req = tab2.net.order.find((r) => r.seq === n);
      }
      if (!req)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到网络请求 ${id}（请求表最多保留最近 ${tab2.net.order.length} 条）`);
      let body = req.body;
      let bodyTruncated = false;
      if (opts2.with_body && body === undefined) {
        try {
          const r = await tab2.cdp.send("Network.getResponseBody", { requestId: req.id });
          let t = String(r?.body ?? "");
          if (r?.base64Encoded) {
            try {
              t = Buffer.from(t, "base64").toString("utf8");
            } catch {}
          }
          if (t.length > 8192) {
            t = t.slice(0, 8192);
            bodyTruncated = true;
          }
          body = t;
          req.body = t;
          req.bodyTruncated = bodyTruncated;
        } catch (e) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `取不到响应体（可能已被浏览器丢弃或尚未完成）；${String(e?.message ?? e).slice(0, 120)}`);
        }
      }
      s2.toolCalls++;
      return {
        id: req.id,
        seq: req.seq,
        url: req.url,
        method: req.method,
        resourceType: req.resourceType,
        status: req.status ?? null,
        mime: req.mime ?? null,
        failed: !!req.failed,
        error: req.error,
        durationMs: req.durationMs ?? null,
        mocked: !!req.mocked,
        reqHeaders: req.reqHeaders,
        respHeaders: req.respHeaders,
        postData: req.postData,
        ...opts2.with_body ? { body: body ?? null, bodyTruncated } : {}
      };
    }
    s2.toolCalls++;
    return { text: formatNet(tab2.net, opts2.limit ?? 30) };
  };
  proto.media = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const kinds = ((opts2.kinds?.length) ? opts2.kinds : ["audio", "video", "image"]).map((k) => String(k).toLowerCase());
    const isAudioUrl = (u, mime, rt) => {
      const m = String(mime ?? "").toLowerCase();
      if (m.startsWith("audio/"))
        return true;
      if (rt && /audio/i.test(rt))
        return true;
      return /\.(mp3|m4a|aac|ogg|oga|wav|flac|opus|wma)(\?|#|$)/i.test(u);
    };
    const isVideoUrl = (u, mime, rt) => {
      const m = String(mime ?? "").toLowerCase();
      if (m.startsWith("video/"))
        return true;
      if (rt && /video/i.test(rt))
        return true;
      return /\.(mp4|webm|mov|mkv|m3u8|ts|flv|avi)(\?|#|$)/i.test(u);
    };
    const isImageUrl = (u, mime, rt) => {
      const m = String(mime ?? "").toLowerCase();
      if (m.startsWith("image/"))
        return true;
      if (rt && /image/i.test(rt))
        return true;
      return /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)(\?|#|$)/i.test(u);
    };
    const want = (u, mime, rt) => {
      if (kinds.includes("audio") && isAudioUrl(u, mime, rt))
        return "audio";
      if (kinds.includes("video") && isVideoUrl(u, mime, rt))
        return "video";
      if (kinds.includes("image") && isImageUrl(u, mime, rt))
        return "image";
      return "";
    };
    const items = [];
    const seen = new Set;
    if (opts2.net !== false) {
      for (const r of tab2.net.order) {
        if (r.failed)
          continue;
        const k = want(r.url, r.mime, r.resourceType);
        if (!k)
          continue;
        const key = "net:" + r.url;
        if (seen.has(key))
          continue;
        seen.add(key);
        items.push({ kind: k, url: r.url, source: "net", mime: r.mime, status: r.status, resourceType: r.resourceType });
      }
    }
    if (opts2.in_page !== false) {
      try {
        const pageItems = await tab2.page.evaluate(() => {
          const out = [];
          const abs = (u) => {
            try {
              return new URL(u, location.href).href;
            } catch {
              return u;
            }
          };
          for (const el of Array.from(document.querySelectorAll("audio, video"))) {
            const tag = el.tagName.toLowerCase();
            const srcs = [];
            if (el.currentSrc)
              srcs.push(el.currentSrc);
            if (el.src)
              srcs.push(el.src);
            for (const s2 of Array.from(el.querySelectorAll("source")))
              if (s2.src)
                srcs.push(s2.src);
            for (const u of srcs)
              out.push({ kind: tag, url: abs(u), source: "dom", current: !!el.currentSrc && u === el.currentSrc, playing: !el.paused && !el.ended, title: el.getAttribute("title") || el.getAttribute("aria-label") || "", duration: Number.isFinite(el.duration) ? Math.round(el.duration * 10) / 10 : undefined });
          }
          for (const el of Array.from(document.querySelectorAll("img"))) {
            const u = el.currentSrc || el.src;
            if (u)
              out.push({ kind: "image", url: abs(u), source: "dom", title: el.alt || el.getAttribute("aria-label") || "" });
          }
          for (const el of Array.from(document.querySelectorAll("[data-src], [data-url], [data-audio], [data-video]"))) {
            for (const a of ["data-src", "data-url", "data-audio", "data-video"]) {
              const v = el.getAttribute(a);
              if (v)
                out.push({ kind: /\.(mp3|m4a|aac|ogg|wav|flac)/i.test(v) ? "audio" : /\.(mp4|webm|mov|m3u8)/i.test(v) ? "video" : "image", url: abs(v), source: "dom", title: el.getAttribute("alt") || el.getAttribute("aria-label") || "" });
            }
          }
          return out;
        }).catch(() => []);
        for (const it of pageItems) {
          if (!it?.url)
            continue;
          const k = want(it.url, undefined, it.kind) || (["audio", "video", "image"].includes(it.kind) ? it.kind : "");
          if (!k || !kinds.includes(k))
            continue;
          const key = "dom:" + it.url;
          if (seen.has(key))
            continue;
          seen.add(key);
          items.push({ kind: k, url: it.url, source: "dom", ...it.title ? { title: it.title } : {}, ...it.playing !== undefined ? { playing: it.playing } : {}, ...it.current !== undefined ? { current: it.current } : {}, ...it.duration !== undefined ? { size: undefined, duration: it.duration } : {} });
        }
      } catch {}
    }
    const byUrl = new Map;
    for (const it of items) {
      const k = it.url;
      const prev = byUrl.get(k);
      if (!prev) {
        byUrl.set(k, { ...it });
        continue;
      }
      byUrl.set(k, { ...prev, ...it, source: prev.source === it.source ? it.source : prev.source + "+" + it.source, mime: prev.mime ?? it.mime, status: prev.status ?? it.status, resourceType: prev.resourceType ?? it.resourceType });
    }
    let out = [...byUrl.values()];
    if (kinds.length)
      out = out.filter((x) => kinds.includes(String(x.kind)));
    const limit = Math.max(1, Math.min(Number(opts2.limit ?? 50) || 50, 300));
    const total = out.length;
    out = out.slice(0, limit);
    s2.toolCalls++;
    return { items: out, total, url: tab2.page.url(), title: await tab2.page.title().catch(() => "") };
  };
  proto.downloadVia = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const url = String(opts2.url ?? "");
    if (!url)
      throw new BrowserError(ErrorCodes.BAD_PARAMS, "download 需要 url");
    assertHttpUrl(url);
    const dir = paths().downloads;
    ensureDir(dir);
    const guess = (() => {
      try {
        const p = new URL(url).pathname;
        const n = decodeURIComponent(p.split("/").pop() || "");
        return n || "download";
      } catch {
        return "download";
      }
    })();
    const safe = String(opts2.filename ?? guess).replace(/[\\/:*?"<>|]+/g, "_").slice(0, 120) || "download";
    const out = opts2.path && /^[\w./\\:-]+$/.test(opts2.path) ? String(opts2.path) : join6(dir, `${Date.now()}-${safe}`);
    let res;
    try {
      res = await tab2.page.evaluate(async (u) => {
        try {
          const r = await fetch(u, { credentials: "include" });
          const buf = new Uint8Array(await r.arrayBuffer());
          let bin = "";
          const chunk = 32768;
          for (let i = 0;i < buf.length; i += chunk)
            bin += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
          return { ok: r.ok, status: r.status, mime: r.headers.get("content-type") || "", len: buf.length, b64: btoa(bin) };
        } catch (e) {
          return { ok: false, error: String(e?.message ?? e).slice(0, 200) };
        }
      }, url);
    } catch (e) {
      throw new BrowserError(ErrorCodes.INTERNAL, `页面内 fetch 失败：${String(e?.message ?? e).slice(0, 200)}`);
    }
    if (!res?.ok)
      throw new BrowserError(ErrorCodes.INTERNAL, `下载失败（${res?.status ?? "?"}）：${res?.error ?? "fetch 未成功"}`, { status: res?.status });
    const buf = Buffer.from(String(res.b64 ?? ""), "base64");
    if (!buf.length)
      throw new BrowserError(ErrorCodes.INTERNAL, "下载内容为空");
    const { writeFileSync } = await import("node:fs");
    writeFileSync(out, buf);
    s2.toolCalls++;
    tab2.journal.push("download", `via-page ${safe} → ${out} (${buf.length}B)`);
    return { path: out, bytes: buf.length, status: res.status, mime: res.mime, url };
  };
  proto.events = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const since = opts2.since ?? 0;
    const { items, total } = tab2.journal.since(since, opts2.limit ?? 20, opts2.kinds);
    const cursor = items.length ? items[items.length - 1].seq : Math.max(since, tab2.journal.cursor);
    s2.toolCalls++;
    const lines = items.map((e) => `#${e.seq} [${e.kind}] ${e.text}`);
    if (total > items.length)
      lines.push(`… 还有 ${total - items.length} 条，用 since=${cursor} 继续`);
    return { text: lines.join(`
`) || "（没有新事件）", cursor };
  };
  proto.trace = async function(sessionId2) {
    await Promise.resolve().then(() => init_trace());
    return traceInfo(sessionId2);
  };
  proto.screencastStart = async function(sessionId2, tabId) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, tabId);
    await tab2.screencastCtl.ensureStarted();
    return tab2;
  };
  proto.screencastStop = async function(sessionId2, tabId) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, tabId);
    tab2.screencast.refCount = 0;
    await tab2.screencastCtl.release();
    return tab2;
  };
  proto.screencastFrame = function(sessionId2, tabId) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return { frame: null, absent: true };
    let tab2;
    try {
      tab2 = this.tab(s2, tabId);
    } catch {
      return { frame: null, absent: true };
    }
    if (tab2.screencast)
      tab2.screencast.lastPollAt = Date.now();
    const f = tab2.screencast.frame;
    return f ? { frame: f, active: tab2.screencast.active, seq: tab2.screencast.seq, lastError: tab2.screencast.lastError } : { frame: null, active: tab2.screencast.active, seq: tab2.screencast.seq, lastError: tab2.screencast.lastError };
  };
  proto.timeline = function(sessionId2, since = 0, limit = 50) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return { items: [], cursor: since };
    const items = [];
    for (const t of s2.tabs) {
      for (const e of t.journal.entries) {
        if (e.seq > since && (e.kind === "action" || e.kind === "navigate" || e.kind === "dialog" || e.kind === "download" || e.kind === "exception" || e.kind === "console" || e.kind === "human")) {
          items.push({ seq: e.seq, ts: e.ts, kind: e.kind, text: e.text, tab: t.id });
        }
      }
    }
    items.sort((a, b) => a.seq - b.seq);
    const cut = items.slice(-limit);
    const cursor = cut.length ? cut[cut.length - 1].seq : since;
    return { items: cut, cursor };
  };
  proto.panelState = function(sessionId2) {
    if (!sessionId2) {
      let best;
      for (const x of this.sessions.values())
        if (!best || x.lastUsedAt > best.lastUsedAt)
          best = x;
      if (!best)
        return { exists: false };
      sessionId2 = best.sessionId;
    }
    const s2 = this.sessions.get(sessionId2);
    if (!s2) {
      const restorable = !!this.hasSavedSession(sessionId2);
      return restorable ? { exists: false, restorable: true, sessionId: sessionId2 } : { exists: false };
    }
    const active = s2.activeTab;
    let viewport = { width: 1280, height: 800 };
    try {
      const vp = active?.page?.viewportSize?.();
      if (vp && vp.width > 0 && vp.height > 0)
        viewport = { width: vp.width, height: vp.height };
    } catch {}
    const tabs = s2.tabs.map((t) => ({
      id: t.id,
      url: t.page.url(),
      title: t.page._lastTitle ?? "",
      active: t === s2.activeTab,
      screencast: { active: t.screencast.active, seq: t.screencast.seq, ts: t.screencast.frame?.ts, width: t.screencast.frame?.width, height: t.screencast.frame?.height, lastError: t.screencast.lastError }
    }));
    const timeline = this.timeline(sessionId2, 0, 30).items;
    let diag;
    try {
      const jmod = exports_journal;
      if (active) {
        const errs = jmod.consoleErrorsSinceNav(active);
        const fails = jmod.failedRequestsSinceNav(active);
        const recentConsole = active.journal.consoleEntries.filter((c2) => (c2.level === "error" || c2.level === "exception" || c2.level === "warning") && c2.seq > (active.net.navMark?.consoleSeq ?? 0)).slice(-5).map((c2) => ({ level: c2.level, text: String(c2.text).slice(0, 200), loc: c2.loc, ts: c2.ts }));
        diag = {
          consoleErrors: errs.length,
          consoleWarnings: recentConsole.filter((c2) => c2.level === "warning").length,
          exceptions: errs.filter((c2) => c2.level === "exception").length,
          failedRequests: fails.length,
          inflightRequests: jmod.inflightRequests(active),
          recentConsole
        };
      } else
        diag = { consoleErrors: 0, consoleWarnings: 0, exceptions: 0, failedRequests: 0, inflightRequests: 0, recentConsole: [] };
    } catch {
      diag = { consoleErrors: 0, consoleWarnings: 0, exceptions: 0, failedRequests: 0, inflightRequests: 0, recentConsole: [] };
    }
    const pendingConfirms = [...s2.pendingConfirms.values()].map((c2) => ({ requestId: c2.requestId, summary: c2.summary, rule: c2.rule, stepIndex: c2.stepIndex, createdAt: c2.createdAt }));
    let status = "idle";
    if (s2.paused)
      status = s2.handoff ? "handoff" : "paused";
    else if (s2.ask)
      status = "ask";
    else if (pendingConfirms.length)
      status = "confirm";
    else if (!tabs.length)
      status = "no-tabs";
    return {
      exists: true,
      sessionId: sessionId2,
      paused: s2.paused,
      toolCalls: s2.toolCalls,
      humanActions: s2.humanActions ?? 0,
      activeTab: s2.activeTab?.id,
      tabs,
      viewport,
      screencast: active ? { active: active.screencast.active, seq: active.screencast.seq, lastError: active.screencast.lastError, ts: active.screencast.frame?.ts } : { active: false, seq: 0 },
      status,
      handoff: s2.handoff ? { requestId: s2.handoff.requestId, reason: s2.handoff.reason, note: s2.handoff.note, createdAt: s2.handoff.createdAt, deadlineAt: s2.handoff.deadlineAt } : null,
      ask: s2.ask ? { requestId: s2.ask.requestId, question: s2.ask.question, options: s2.ask.options, multi: s2.ask.multi, allow_text: s2.ask.allow_text, createdAt: s2.ask.createdAt, deadlineAt: s2.ask.deadlineAt } : null,
      spotlight: active && active.spotlight && Date.now() - active.spotlight.ts < active.spotlight.ttlMs ? active.spotlight : null,
      pendingConfirms,
      policy: s2.policy,
      timeline,
      lastClosedAt: s2.lastClosedAt,
      kernelRestarts: this.kernelRestarts ?? 0,
      lastKernelDrop: this.lastKernelDrop ?? null,
      restorable: !!this.hasSavedSession(sessionId2),
      diag
    };
  };
  proto.pickAt = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const x = Number(opts2.x), y = Number(opts2.y);
    if (!Number.isFinite(x) || !Number.isFinite(y))
      throw new BrowserError(ErrorCodes.BAD_PARAMS, "pickAt 需要数值坐标 x/y（页面视口 CSS 像素）");
    const vp = tab2.page.viewportSize?.() ?? { width: 0, height: 0 };
    if (vp.width && vp.height && (x < 0 || y < 0 || x > vp.width || y > vp.height))
      return { found: false, reason: "坐标超出视口", x, y, viewport: vp };
    const frameId = (await tab2.cdp.send("Page.getFrameTree")).frameTree.frame.id;
    const world = tab2.snapshot?.isolatedWorlds.get(frameId) ?? (await tab2.cdp.send("Page.createIsolatedWorld", { frameId, worldName: "dsh-aib-pick", grantUniveralAccess: false })).executionContextId;
    const gen = tab2.snapshot?.gen ?? -1;
    const src = inspectElementInPage.toString();
    const res = await tab2.cdp.send("Runtime.evaluate", {
      contextId: world,
      expression: `(function(x, y, gen, src){
        const hit = document.elementFromPoint(x, y);
        if (!hit) return { found: false };
        let el = hit; let ref = undefined;
        // 向上找带当前代际号 expando 的祖先（点到子元素时也能取到按钮/链接的 ref）
        for (let k = 0; k < 6 && el; k++, el = el.parentElement) { if (el.__aib !== undefined && el.__aibg === gen) { ref = el.__aib; break } }
        const fn = (0, eval)('(' + src + ')');
        const info = fn(el || hit);
        return { found: true, refIdx: ref, info };
      })(${x}, ${y}, ${gen}, ${JSON.stringify(src)})`,
      returnByValue: true
    });
    const v = res?.result?.value;
    if (!v?.found)
      return { found: false, x, y };
    const info = v.info ?? {};
    let ref;
    if (typeof v.refIdx === "number" && tab2.snapshot) {
      for (const e of tab2.snapshot.refs.values())
        if (e.idx === v.refIdx && e.ref) {
          ref = e.ref;
          break;
        }
    }
    s2.toolCalls++;
    return { found: true, ref, selector: info.selector, role: info.role, name: info.name, tag: info.tag, text: String(info.context || "").slice(0, 80), rect: info.rect, sid: tab2.snapshot?.sid };
  };
  proto.input = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const MODS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };
    const mask = (m) => (Array.isArray(m) ? m : []).reduce((a, k) => a | (MODS[k] ?? 0), 0);
    const BTN = { none: 0, left: 1, middle: 2, right: 3, back: 4, forward: 5 };
    const events = Array.isArray(opts2.events) ? opts2.events.slice(0, 200) : [];
    let handled = 0;
    for (const ev of events) {
      if (!ev || typeof ev !== "object")
        continue;
      if (ev.type === "mouse") {
        const x = Math.max(0, Number(ev.x) || 0), y = Math.max(0, Number(ev.y) || 0);
        const button = String(ev.button ?? "left");
        const buttons = Number(ev.buttons ?? 0);
        await tab2.cdp.send("Input.dispatchMouseEvent", {
          type: ev.action === "move" ? "mouseMoved" : ev.action === "up" ? "mouseReleased" : ev.action === "wheel" ? "mouseWheel" : "mousePressed",
          x,
          y,
          button,
          buttons,
          clickCount: Number(ev.clickCount ?? 1),
          modifiers: mask(ev.modifiers),
          ...ev.action === "wheel" ? { deltaX: Number(ev.dx ?? 0), deltaY: Number(ev.dy ?? 0) } : {}
        });
        handled++;
      } else if (ev.type === "key") {
        const down = ev.action !== "up";
        const keyCode = String(ev.key ?? "");
        const code2 = String(ev.code ?? "");
        const vk = Number(ev.windowsVirtualKeyCode ?? ev.vk ?? 0) || keyToVk(keyCode);
        const mods = mask(ev.modifiers);
        const k = keyCode;
        const nonPrint = k.length === 0 || k === "Enter" || k === "Tab" || k === "Backspace" || k === "Delete" || k === "Escape" || k === "Insert" || k === "Home" || k === "End" || k === "PageUp" || k === "PageDown" || k === "ContextMenu" || k === "Dead" || k === "Process" || k.startsWith("Arrow") || /^F\d{1,2}$/.test(k) || ["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(k);
        const modsNoShift = mods & -9;
        let text = down && ev.text ? String(ev.text) : undefined;
        if (!text && down && modsNoShift === 0 && !nonPrint)
          text = k;
        await tab2.cdp.send("Input.dispatchKeyEvent", {
          type: down ? "keyDown" : "keyUp",
          key: keyCode,
          code: code2,
          windowsVirtualKeyCode: vk,
          nativeVirtualKeyCode: vk,
          text,
          unmodifiedText: text,
          modifiers: mods,
          autoRepeat: !!ev.repeat,
          location: 0,
          isKeypad: false
        });
        handled++;
      } else if (ev.type === "text") {
        const text = String(ev.text ?? "");
        if (text) {
          await tab2.cdp.send("Input.insertText", { text });
          handled++;
        }
      }
    }
    s2.humanActions = (s2.humanActions ?? 0) + handled;
    if (handled)
      tab2.journal.push("human", summarizeHumanInput(events));
    this.pushEvent?.({ event: "page.human", params: { sessionId: sessionId2, tab: tab2.id, count: handled, ts: Date.now() } });
    return { ok: true, handled };
  };
  proto.nav = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const before = tab2.page.url();
    if (opts2.op === "goto") {
      const url = normalizePanelUrl(String(opts2.url ?? ""));
      assertHttpUrl(url);
      await tab2.page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    } else if (opts2.op === "back")
      await tab2.page.goBack({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null);
    else if (opts2.op === "forward")
      await tab2.page.goForward({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null);
    else
      await tab2.page.reload({ waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => null);
    const after = tab2.page.url();
    tab2.journal.push("human", `human: 导航 ${before} → ${after}`);
    s2.humanActions = (s2.humanActions ?? 0) + 1;
    tab2.snapshot = undefined;
    return { ok: true, url: after, title: await tab2.page.title().catch(() => "") };
  };
  proto.ask = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const question = String(opts2.question ?? "").trim().slice(0, 500);
    if (!question)
      throw new BrowserError(ErrorCodes.BAD_PARAMS, "browser_ask 需要 question");
    const options = Array.isArray(opts2.options) ? opts2.options.map((x) => String(x).slice(0, 200)).filter(Boolean).slice(0, 12) : undefined;
    const multi = !!opts2.multi;
    const allow_text = opts2.allow_text !== false;
    if (s2.ask)
      this.settleAsk(s2, { answered: false, timedOut: true });
    const requestId = Math.random().toString(36).slice(2, 10);
    const timeoutMs2 = Math.max(500, Math.min(Number(opts2.timeoutMs ?? 120000) || 120000, 3600000));
    const deadlineAt = Date.now() + timeoutMs2;
    const answers = { n: 0 };
    const result = await new Promise((resolve) => {
      const a = { requestId, question, options, multi, allow_text, createdAt: Date.now(), deadlineAt, answers: 0, resolve };
      a.timer = setTimeout(() => {
        this.settleAsk(s2, { answered: false, timedOut: true });
      }, timeoutMs2);
      s2.ask = a;
      this.pushEvent?.({ event: "session.ask", params: { sessionId: sessionId2, requestId, question, options, multi, allow_text, deadlineAt } });
    });
    s2.lastAsk = { question, answer: result, ts: Date.now() };
    this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused: s2.paused } });
    return result;
  };
  proto.answer = function(sessionId2, opts2) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2?.ask)
      return { ok: false, found: false };
    if (opts2.requestId && opts2.requestId !== s2.ask.requestId)
      return { ok: false, found: false };
    const choices = Array.isArray(opts2.choices) ? opts2.choices.map(String) : undefined;
    const choice = opts2.choice === undefined ? choices ? choices[0] ?? null : null : opts2.choice === null ? null : String(opts2.choice);
    const text = opts2.text === undefined ? undefined : String(opts2.text).slice(0, 2000);
    this.settleAsk(s2, { answered: true, choice, ...choices ? { choices } : {}, ...text !== undefined ? { text } : {} });
    return { ok: true, found: true };
  };
  proto.pendingAsk = function(sessionId2) {
    const s2 = this.sessions.get(sessionId2);
    const a = s2?.ask;
    if (!a)
      return null;
    return { requestId: a.requestId, question: a.question, options: a.options, multi: a.multi, allow_text: a.allow_text, createdAt: a.createdAt, deadlineAt: a.deadlineAt };
  };
  proto.highlight = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const ttlMs = Math.max(500, Math.min(Number(opts2.ttlMs ?? 6000) || 6000, 60000));
    const boxes = [];
    const steps = await Promise.resolve().then(() => (init_steps(), {}));
    const oidOf = async (rt) => {
      if (rt?.objectId)
        return rt.objectId;
      if (rt?.entry)
        return getObjectId(tab2, rt.entry, rt.worldId).catch(() => {
          return;
        });
      return;
    };
    const addFromState = async (getState, meta) => {
      const r = await getState();
      if (!r || !(r.w > 0) || !(r.h > 0))
        return;
      boxes.push({ ...meta, rect: { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.w * 10) / 10, h: Math.round(r.h * 10) / 10 } });
    };
    const scrollIntoViewIfNeeded = async (objectId) => {
      await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(){ const r = this.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) this.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); }` }).catch(() => {});
    };
    const rectOf = async (objectId) => {
      const rr = await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(){ const r = this.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }`, returnByValue: true }).catch(() => null);
      return rr?.result?.value;
    };
    const targets = [];
    if (Array.isArray(opts2.refs))
      for (const r of opts2.refs)
        targets.push({ ref: String(r) });
    if (opts2.ref)
      targets.push({ ref: opts2.ref, label: opts2.label });
    if (opts2.target)
      targets.push({ target: opts2.target, label: opts2.label });
    if (opts2.selector)
      targets.push({ selector: opts2.selector, label: opts2.label });
    const errors = [];
    for (const t of targets) {
      try {
        if (t.ref) {
          const rt = await resolveTarget(tab2, { type: "click", ref: t.ref }, { timeoutMs: 600 });
          if (rt.oopif) {
            const b = await rt.oopif.handle.boundingBox().catch(() => null);
            const pt = await oopifPoint(rt.oopif).catch(() => null);
            if (b && pt)
              boxes.push({ ref: t.ref, label: t.label, rect: { x: Math.round(pt.x - b.width / 2), y: Math.round(pt.y - b.height / 2), w: Math.round(b.width), h: Math.round(b.height) } });
          } else {
            const oid = await oidOf(rt);
            if (oid) {
              if (opts2.scroll !== false) {
                await scrollIntoViewIfNeeded(oid);
                await sleep2(60);
              }
              await addFromState(() => rectOf(oid), { ref: t.ref, label: t.label ?? rt.matched?.name });
            }
          }
        } else if (t.target) {
          const rt = await resolveTarget(tab2, { type: "click", target: t.target }, { timeoutMs: 800 });
          if (rt.oopif) {
            const b = await rt.oopif.handle.boundingBox().catch(() => null);
            const pt = await oopifPoint(rt.oopif).catch(() => null);
            if (b && pt)
              boxes.push({ label: t.label, rect: { x: Math.round(pt.x - b.width / 2), y: Math.round(pt.y - b.height / 2), w: Math.round(b.width), h: Math.round(b.height) } });
          } else {
            const oid = await oidOf(rt);
            if (oid) {
              if (opts2.scroll !== false) {
                await scrollIntoViewIfNeeded(oid);
                await sleep2(60);
              }
              await addFromState(() => rectOf(oid), { label: t.label, role: rt.matched?.role, name: rt.matched?.name, ref: rt.matched?.ref });
            }
          }
        } else if (t.selector) {
          const w = await tab2.page.evaluate((sel) => {
            let el = null;
            try {
              el = document.querySelector(sel);
            } catch {
              el = null;
            }
            if (!el)
              return null;
            const r = el.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0)
              return null;
            el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
            const r2 = el.getBoundingClientRect();
            return { x: r2.left, y: r2.top, w: r2.width, h: r2.height };
          }, t.selector).catch(() => null);
          if (w)
            boxes.push({ selector: t.selector, label: t.label, rect: { x: Math.round(w.x * 10) / 10, y: Math.round(w.y * 10) / 10, w: Math.round(w.w * 10) / 10, h: Math.round(w.h * 10) / 10 } });
          else
            errors.push(`selector: ${t.selector}`);
        }
      } catch (e) {
        errors.push(`${t.ref ?? (t.target ? "target" : "selector")}: ${String(e?.message ?? e).slice(0, 120)}`);
      }
    }
    const ts = Date.now();
    const sp = boxes.length ? { boxes, ts, ttlMs } : undefined;
    tab2.spotlight = sp;
    if (sp)
      this.pushEvent?.({ event: "page.spotlight", params: { sessionId: sessionId2, tab: tab2.id, boxes: sp.boxes, ts, ttlMs } });
    s2.toolCalls++;
    return { ok: boxes.length > 0, count: boxes.length, boxes: sp?.boxes ?? [], ttlMs, ...errors.length ? { errors } : {} };
  };
  async function buildCheckpoint(s2, tab2) {
    const cp = { ts: Date.now(), url: "", title: "", tab: tab2?.id, tabs: s2.tabs.length, fields: [], humanActions: s2.humanActions ?? 0, recentHuman: [] };
    try {
      cp.url = tab2?.page.url() ?? "";
    } catch {}
    try {
      cp.title = tab2?.page?._lastTitle ?? "";
    } catch {}
    try {
      cp.fields = [];
      if (tab2) {
        const vals = await tab2.page.evaluate(() => {
          const arr = [];
          for (const el of Array.from(document.querySelectorAll("input, textarea, select"))) {
            if (el.type === "password" || el.type === "hidden")
              continue;
            const label = el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || el.id || "";
            if (!label)
              continue;
            const v = el.value;
            if (v)
              arr.push({ label: String(label).slice(0, 60), value: String(v).slice(0, 120) });
          }
          return arr;
        });
        cp.fields = vals;
      }
    } catch {}
    try {
      const j = tab2?.journal?.entries ?? [];
      cp.recentHuman = j.filter((e) => e.kind === "human").slice(-5).map((e) => e.text.slice(0, 200));
    } catch {}
    return cp;
  }
  proto.handoff = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const reason = String(opts2.reason ?? "需要你接管浏览器").slice(0, 300);
    const note = String(opts2.note ?? "").slice(0, 1000);
    if (s2.handoff)
      this.settleHandoff(s2, { resumed: false, timedOut: true });
    const requestId = Math.random().toString(36).slice(2, 10);
    const timeoutMs2 = Math.max(500, Math.min(Number(opts2.timeoutMs ?? 300000) || 300000, 3600000));
    s2.paused = true;
    try {
      s2.handoffCheckpoint = await buildCheckpoint(s2, s2.activeTab);
    } catch {}
    this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused: true } });
    const result = await new Promise((resolve) => {
      const h = {
        requestId,
        reason,
        note,
        createdAt: Date.now(),
        deadlineAt: Date.now() + timeoutMs2,
        resolve
      };
      h.timer = setTimeout(() => {
        this.settleHandoff(s2, { resumed: false, timedOut: true });
      }, timeoutMs2);
      s2.handoff = h;
      this.pushEvent?.({ event: "session.handoff", params: { sessionId: sessionId2, requestId, reason, note, deadlineAt: h.deadlineAt } });
    });
    s2.paused = false;
    let checkpoint = s2.handoffCheckpoint;
    if (result.resumed && checkpoint) {
      try {
        const now = await buildCheckpoint(s2, s2.activeTab);
        checkpoint = { ...checkpoint, after: { url: now.url, title: now.title, fields: now.fields, humanActions: now.humanActions } };
        checkpoint.urlChanged = !!now.url && now.url !== s2.handoffCheckpoint?.url;
      } catch {}
    }
    s2.handoffCheckpoint = undefined;
    if (result.resumed)
      s2.resumeNote = { note: result.note ?? "", elapsedMs: result.elapsedMs, ts: Date.now() };
    this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused: false } });
    const out = { ...result };
    if (result.note)
      out.note = result.note;
    if (checkpoint)
      out.checkpoint = checkpoint;
    return out;
  };
  proto.consumeResumeNote = function(sessionId2) {
    const s2 = this.sessions.get(sessionId2);
    const n = s2?.resumeNote;
    if (s2)
      s2.resumeNote = undefined;
    return n ?? null;
  };
  function sessionFile(sessionId2) {
    const dir = ensureDir(paths().sessions);
    const safe = sessionId2.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 80) || "default";
    return join6(dir, safe + ".json");
  }
  proto.saveSession = async function(sessionId2) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return { saved: false, reason: "no-session" };
    try {
      const state = await s2.context.storageState();
      const tabs = s2.tabs.map((t) => ({ url: t.page.url(), title: t.lastTitle ?? t.page._lastTitle ?? "" }));
      const rec = {
        version: 1,
        sessionId: sessionId2,
        savedAt: Date.now(),
        cookies: state.cookies ?? [],
        origins: state.origins ?? [],
        tabs,
        activeTab: Math.max(0, s2.tabs.indexOf(s2.activeTab)),
        paused: s2.paused,
        policy: s2.policy
      };
      const { writeFileSync } = await import("node:fs");
      writeFileSync(sessionFile(sessionId2), JSON.stringify(rec), "utf8");
      return { saved: true, file: sessionFile(sessionId2), cookies: rec.cookies.length, origins: rec.origins.length, tabs: tabs.length };
    } catch (e) {
      return { saved: false, error: String(e?.message ?? e) };
    }
  };
  proto.restoreSession = async function(sessionId2) {
    const f = sessionFile(sessionId2);
    const { existsSync, readFileSync } = await import("node:fs");
    if (!existsSync(f))
      return { restored: false, reason: "no-save" };
    let rec;
    try {
      rec = JSON.parse(readFileSync(f, "utf8"));
    } catch (e) {
      return { restored: false, reason: "bad-file", error: String(e?.message ?? e) };
    }
    if (this.sessions.has(sessionId2))
      this.close(sessionId2).catch(() => {});
    const s2 = await this.ensure(sessionId2);
    try {
      if (Array.isArray(rec.cookies) && rec.cookies.length) {
        const cookies = rec.cookies.map((c2) => ({ ...c2, sameSite: c2.sameSite === "Lax" || c2.sameSite === "Strict" || c2.sameSite === "None" ? c2.sameSite : "Lax" }));
        await s2.context.addCookies(cookies);
      }
    } catch {}
    const tabs = (Array.isArray(rec.tabs) ? rec.tabs : []).filter((t) => /^https?:/i.test(String(t.url || ""))).slice(0, 20);
    const urls = [];
    for (const t of tabs) {
      try {
        const tab2 = await this.newTab(s2, String(t.url));
        urls.push(tab2.page.url());
      } catch {}
    }
    try {
      for (const o of rec.origins ?? []) {
        const items = Array.isArray(o.localStorage) ? o.localStorage : [];
        if (!items.length)
          continue;
        const tab2 = s2.tabs.find((t) => {
          try {
            return new URL(t.page.url()).origin === o.origin;
          } catch {
            return false;
          }
        });
        if (!tab2)
          continue;
        await tab2.page.evaluate((arr) => {
          for (const it of arr) {
            try {
              localStorage.setItem(it.name, it.value);
            } catch {}
          }
        }, items).catch(() => {});
      }
    } catch {}
    if (typeof rec.paused === "boolean")
      s2.paused = rec.paused;
    if (rec.policy && typeof rec.policy === "object")
      s2.policy = { ...s2.policy, ...rec.policy };
    if (typeof rec.activeTab === "number" && s2.tabs[rec.activeTab])
      s2.activeTab = s2.tabs[rec.activeTab];
    this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused: s2.paused, restored: true, tabs: s2.tabs.length } });
    return { restored: true, tabs: s2.tabs.length, urls, cookies: (rec.cookies ?? []).length };
  };
  proto.forgetSession = function(sessionId2) {
    const f = sessionFile(sessionId2);
    const existsSync = existsSyncImpl;
    if (!existsSync(f))
      return { forgotten: false, reason: "no-save" };
    const unlinkSync = unlinkSyncImpl;
    try {
      unlinkSync(f);
      return { forgotten: true, file: f };
    } catch (e) {
      return { forgotten: false, error: String(e?.message ?? e) };
    }
  };
  proto.hasSavedSession = function(sessionId2) {
    const f = sessionFile(sessionId2);
    return existsSyncImpl(f);
  };
  proto.downloads = function(sessionId2, limit = 30) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return { items: [], total: 0 };
    const items = [...s2.downloads ?? []].slice(-limit).reverse();
    return { items, total: s2.downloads?.length ?? 0 };
  };
  proto.sessionsList = function() {
    const out = [];
    for (const s2 of this.sessions.values()) {
      let url = "", title = "";
      try {
        url = s2.activeTab?.page.url() ?? "";
        title = s2.activeTab?.page?._lastTitle ?? "";
      } catch {}
      out.push({
        sessionId: s2.sessionId,
        paused: s2.paused,
        tabs: s2.tabs.length,
        activeTab: s2.activeTab?.id,
        url,
        title,
        toolCalls: s2.toolCalls,
        humanActions: s2.humanActions ?? 0,
        lastUsedAt: s2.lastUsedAt,
        createdAt: s2.createdAt,
        handoff: s2.handoff ? { reason: s2.handoff.reason } : null,
        pendingConfirms: s2.pendingConfirms.size
      });
    }
    out.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
    return { sessions: out, kernelRestarts: this.kernelRestarts ?? 0, active: this.sessions.size };
  };
  function resolveDomTarget(tab2, sel) {
    return (async () => {
      const s2 = tab2.snapshot;
      if (!s2)
        return null;
      if (sel.startsWith("@")) {
        const entry = s2.refs.get(sel);
        if (!entry)
          throw new BrowserError(ErrorCodes.STALE_REF, `快照 ${s2.sid} 中没有 ${sel}；请重新调用 browser_snapshot`);
        return null;
      }
      return null;
    })();
  }
  const DOM_STYLE_KEYS = ["display", "position", "visibility", "opacity", "z-index", "overflow", "pointer-events", "color", "background-color", "font-size", "font-weight", "font-family", "margin", "padding", "border", "flex-direction", "grid-template-columns", "transform", "cursor"];
  proto.dom = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const op = opts2.op ?? "html";
    const sel = opts2.selector || opts2.ref || "";
    if (!sel)
      throw new BrowserError(ErrorCodes.BAD_PARAMS, "需要 ref（@eN）或 selector");
    let resolved;
    if (sel.startsWith("@")) {
      const steps = await Promise.resolve().then(() => (init_steps(), {}));
      const res = await resolveRef(tab2, sel);
      if (res.oopif)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "browser_dom 暂不支持跨域 iframe 内元素（OOPIF 请用 browser_inspect）");
      const objectId = await getObjectId(tab2, res.entry, res.worldId);
      resolved = { via: "ref", objectId, entry: res.entry, worldId: res.worldId };
      const rr = await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(){ return { tag: this.tagName ? this.tagName.toLowerCase() : '', id: this.id || '', cls: this.className || '' } }`, returnByValue: true });
      const tag = rr?.result?.value?.tag ?? "";
      if (op !== "html" && op !== "outline") {
        const fnSrc = op === "styles" ? STYLES_FN_SRC : RULES_FN_SRC;
        const out = await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(){ return (${fnSrc})(this) }`, returnByValue: true });
        s2.toolCalls++;
        return { op, ref: sel, ...out?.result?.value ?? { note: "无法读取" } };
      }
      if (op === "html") {
        const out = await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(){ return (${HTML_FN_SRC})(this) }`, returnByValue: true });
        s2.toolCalls++;
        return { op, ref: sel, html: out?.result?.value?.html ?? "", truncated: !!out?.result?.value?.truncated, tag: out?.result?.value?.tag };
      }
      const depth = Math.max(0, Math.min(Number(opts2.depth ?? 3) || 3, 8));
      const out = await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(){ return (${OUTLINE_FN_SRC})(this, ${depth}) }`, returnByValue: true });
      s2.toolCalls++;
      return { op, ref: sel, ...out?.result?.value ?? { lines: [] } };
    }
    if (op === "html") {
      const r = await tab2.page.evaluate((arg) => {
        const el = document.querySelector(arg.sel);
        if (!el)
          return null;
        const f = (0, eval)("(" + arg.fn + ")");
        return f(el);
      }, { sel, fn: HTML_FN_SRC }).catch(() => null);
      if (!r)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`);
      s2.toolCalls++;
      return { op, selector: sel, ...r };
    }
    if (op === "styles" || op === "rules") {
      const fn = op === "styles" ? STYLES_FN_SRC : RULES_FN_SRC;
      const r = await tab2.page.evaluate((arg) => {
        const el = document.querySelector(arg.sel);
        if (!el)
          return null;
        const f = (0, eval)("(" + arg.fn + ")");
        return f(el);
      }, { sel, fn }).catch(() => null);
      if (!r)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`);
      s2.toolCalls++;
      return { op, selector: sel, ...r };
    }
    const depth = Math.max(0, Math.min(Number(opts2.depth ?? 3) || 3, 8));
    const r = await tab2.page.evaluate((arg) => {
      const el = document.querySelector(arg.sel);
      if (!el)
        return null;
      const f = (0, eval)("(" + arg.fn + ")");
      return f(el, arg.depth);
    }, { sel, fn: OUTLINE_FN_SRC, depth }).catch(() => null);
    if (!r)
      throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`);
    s2.toolCalls++;
    return { op, selector: sel, ...r };
  };
  const HTML_FN_SRC = `function (el) {
  var clone = el.cloneNode(true);
  var inputs = el.querySelectorAll ? el.querySelectorAll('input') : [];
  try {
    var orig = el.querySelectorAll('input');
    for (var i = 0; i < orig.length; i++) {
      var o = orig[i], c = clone.querySelectorAll('input')[i];
      if (!c) continue;
      if ((o.type || '').toLowerCase() === 'password') { c.setAttribute('value', '••••') } else if (o.value) { c.setAttribute('value', String(o.value).slice(0, 200)) }
    }
    if (el.tagName === 'INPUT') { var t = clone; if ((el.type||'').toLowerCase()==='password') t.setAttribute('value','••••'); else if (el.value) t.setAttribute('value', String(el.value).slice(0,200)) }
  } catch (e) {}
  var html = clone.outerHTML || '';
  var truncated = html.length > 2000;
  if (truncated) html = html.slice(0, 2000) + '…（截断，共 ' + (clone.outerHTML || '').length + ' 字）';
  return { html: html, truncated: truncated, tag: String(el.tagName || '').toLowerCase() };
}`;
  const STYLES_FN_SRC = `function (el) {
  var cs = getComputedStyle(el);
  var keys = ${JSON.stringify(DOM_STYLE_KEYS)};
  var styles = {};
  for (var i = 0; i < keys.length; i++) styles[keys[i]] = cs.getPropertyValue(keys[i]);
  var r = el.getBoundingClientRect();
  var box = { x: Math.round(r.left*10)/10, y: Math.round(r.top*10)/10, w: Math.round(r.width*10)/10, h: Math.round(r.height*10)/10 };
  var extra = {};
  ['padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-right','margin-bottom','margin-left','border-top-width','border-right-width','border-bottom-width','border-left-width'].forEach(function(k){ extra[k] = cs.getPropertyValue(k) });
  return { styles: styles, box: box, boxModel: extra, visible: !(cs.display==='none'||cs.visibility==='hidden'||r.width<=0||r.height<=0) };
}`;
  const RULES_FN_SRC = `function (el) {
  var out = []; var sheets = 0; var unreadable = 0;
  try { sheets = document.styleSheets.length } catch (e) {}
  for (var i = 0; i < document.styleSheets.length; i++) {
    var rules; try { rules = document.styleSheets[i].cssRules } catch (e) { unreadable++; continue }
    if (!rules) continue;
    (function walk(rs, href) {
      for (var j = 0; j < rs.length; j++) {
        var rule = rs[j];
        if (!rule.selectorText) { if (rule.cssRules) walk(rule.cssRules, href); continue }
        var matched = false; try { matched = el.matches(rule.selectorText) } catch (e) { matched = false }
        if (matched) out.push({ selector: rule.selectorText.slice(0, 160), style: String(rule.style && rule.style.cssText || '').slice(0, 400), sheet: href || ('#' + i) });
      }
    })(rules, document.styleSheets[i].href);
    if (out.length > 40) break;
  }
  return { matchCount: out.length, rules: out.slice(0, 40), sheets: sheets, unreadableSheets: unreadable };
}`;
  const OUTLINE_FN_SRC = `function (el, depth) {
  var lines = [];
  function tagOf(n) {
    var t = String(n.tagName || '').toLowerCase();
    var id = n.id ? '#' + n.id : '';
    var cls = '';
    try { var c = String(n.getAttribute && n.getAttribute('class') || '').trim().split(/\\s+/).filter(function(x){return x && x.length < 40}).slice(0, 2).join('.'); if (c) cls = '.' + c } catch (e) {}
    var extra = '';
    try { if (n.getAttribute && n.getAttribute('role')) extra += '[role=' + n.getAttribute('role') + ']' } catch (e) {}
    return t + id + cls + extra;
  }
  function walk(n, d) {
    if (lines.length >= 200) return;
    var pad = new Array(d + 1).join('  ');
    var txt = '';
    try { if (n.childElementCount === 0) txt = ' — ' + String(n.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60) } catch (e) {}
    var r = null; try { r = n.getBoundingClientRect(); } catch (e) {}
    var vis = r ? (r.width > 0 && r.height > 0) : false;
    lines.push(pad + tagOf(n) + (vis ? '' : ' [hidden]') + txt);
    if (d >= depth) return;
    for (var i = 0; i < n.children.length; i++) walk(n.children[i], d + 1);
  }
  walk(el, 0);
  return { lines: lines, total: lines.length };
}`;
  proto.storage = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const op = opts2.op ?? "cookies";
    const clip = (v, n = 200) => {
      const t = String(v ?? "");
      return t.length > n ? t.slice(0, n) + "…" : t;
    };
    if (op === "cookies") {
      const all = await s2.context.cookies(opts2.url ? [opts2.url] : opts2.domain ? ["http://" + opts2.domain, "https://" + opts2.domain] : undefined).catch(() => []);
      const items = all.slice(0, 100).map((c2) => ({ name: String(c2.name).slice(0, 80), domain: String(c2.domain), path: c2.path || "/", httpOnly: !!c2.httpOnly, secure: !!c2.secure, sameSite: c2.sameSite || "", expires: c2.expires, value: clip(c2.value, 200) }));
      s2.toolCalls++;
      return { op, count: all.length, items };
    }
    if (op === "local" || op === "session") {
      const items = await tab2.page.evaluate((k) => {
        try {
          const st = k === "session" ? window.sessionStorage : window.localStorage;
          const out = [];
          for (let i = 0;i < st.length; i++) {
            const key = st.key(i);
            if (key === null)
              continue;
            out.push({ key: key.slice(0, 100), value: String(st.getItem(key) ?? "").slice(0, 200) });
          }
          return out;
        } catch (e) {
          return [];
        }
      }, op).catch(() => []);
      s2.toolCalls++;
      return { op, origin: (() => {
        try {
          return new URL(tab2.page.url()).origin;
        } catch {
          return "";
        }
      })(), count: items.length, items };
    }
    if (!opts2.approved) {
      const hit = { type: "storage", summary: `修改页面存储：${op}${opts2.key ? " " + opts2.key : ""}${opts2.value !== undefined ? " = " + clip(opts2.value, 60) : ""}`, rule: "storage-write" };
      const r = await this.requestConfirm(s2, hit, 0, { type: "storage", ...opts2 });
      if (!r.approved) {
        tab2.journal.push("action", `confirm denied: storage ${op}`);
        return { status: "needs_confirmation", confirm: r.confirm ?? { requestId: "", stepIndex: 0, type: "storage", summary: hit.summary, rule: hit.rule, remembered: r.auto } };
      }
      tab2.journal.push("action", `confirm approved: storage ${op}`);
    }
    const kind = opts2.kind ?? "local";
    if (!opts2.key && op !== "clear")
      throw new BrowserError(ErrorCodes.BAD_PARAMS, "需要 key");
    const done = await tab2.page.evaluate((arg) => {
      try {
        const st = arg.kind === "session" ? window.sessionStorage : window.localStorage;
        if (arg.op === "set") {
          st.setItem(arg.key, arg.value);
          return { ok: true, key: arg.key, value: String(st.getItem(arg.key) ?? "").slice(0, 200) };
        }
        if (arg.op === "delete") {
          st.removeItem(arg.key);
          return { ok: true, deleted: arg.key };
        }
        if (arg.op === "clear") {
          st.clear();
          return { ok: true, cleared: arg.kind };
        }
        return { ok: false };
      } catch (e) {
        return { ok: false, error: String(e && e.message || e) };
      }
    }, { op, kind, key: String(opts2.key ?? ""), value: String(opts2.value ?? "") }).catch((e) => ({ ok: false, error: String(e?.message ?? e) }));
    s2.toolCalls++;
    return { op, kind, ...done };
  };
  proto.perf = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const op = opts2.op ?? "metrics";
    if (op === "metrics") {
      try {
        if (!tab2.perfEnabled) {
          await tab2.cdp.send("Performance.enable", { timeDomain: "timeTicks" });
          tab2.perfEnabled = true;
        }
      } catch {}
      const r = await tab2.cdp.send("Performance.getMetrics").catch((e) => {
        throw new BrowserError(ErrorCodes.INTERNAL, `Performance.getMetrics 失败：${String(e?.message ?? e).slice(0, 160)}`);
      });
      const m = {};
      for (const x of r?.metrics ?? [])
        if (typeof x.value === "number")
          m[String(x.name)] = Math.round(x.value * 100) / 100;
      const pick = {};
      for (const k of ["Nodes", "Documents", "JSHeapUsedSize", "JSHeapTotalSize", "LayoutCount", "RecalcStyleCount", "LayoutDuration", "RecalcStyleDuration", "ScriptDuration", "TaskDuration", "Timestamp"])
        if (k in m)
          pick[k] = m[k];
      s2.toolCalls++;
      return { op, metrics: pick };
    }
    if (op === "navigation") {
      const r = await tab2.page.evaluate(() => {
        const n = performance.getEntriesByType("navigation")[0] || {};
        const fcp = performance.getEntriesByName("first-contentful-paint")[0];
        const out = {};
        for (const k of ["startTime", "domContentLoadedEventEnd", "loadEventEnd", "responseEnd", "requestStart", "domInteractive", "duration", "transferSize"])
          if (typeof n[k] === "number")
            out[k] = Math.round(n[k]);
        if (fcp)
          out.firstContentfulPaint = Math.round(fcp.startTime);
        return out;
      }).catch(() => ({}));
      s2.toolCalls++;
      return { op, timing: r };
    }
    const top = Math.max(1, Math.min(Number(opts2.top ?? 10) || 10, 50));
    const r = await tab2.page.evaluate((n) => {
      const list = performance.getEntriesByType("resource");
      const items = list.map((e) => ({ name: String(e.name || "").slice(0, 160), type: String(e.initiatorType || ""), duration: Math.round(e.duration || 0), transferSize: e.transferSize || 0 })).sort((a, b) => b.duration - a.duration || b.transferSize - a.transferSize).slice(0, n);
      return { total: list.length, items };
    }, top).catch(() => ({ total: 0, items: [] }));
    s2.toolCalls++;
    return { op, ...r };
  };
  proto.assert = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const r = await runChecks(tab2, { ref: opts2.ref, selector: opts2.selector, target: opts2.target, url: opts2.url, text: opts2.text, value: opts2.value, visible: opts2.visible, checked: opts2.checked, count: opts2.count, no_console_errors: opts2.no_console_errors, no_failed_requests: opts2.no_failed_requests });
    s2.toolCalls++;
    if (r.ok || opts2.include_report === false)
      return r;
    let report;
    try {
      report = await buildEvidence(tab2, { checks: r.checks, message: r.message, sessionId: sessionId2, sid: tab2.snapshot?.sid, title: tab2.page._lastTitle ?? "" });
    } catch {}
    return { ...r, ...report ? { report } : {} };
  };
  proto.env = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const any = ["viewport", "user_agent", "locale", "timezone", "color_scheme", "offline", "throttle", "http_auth", "clear_http_auth"].some((k) => opts2[k] !== undefined);
    if (any) {
      try {
        if (opts2.viewport) {
          const w = Math.max(100, Math.min(5000, Math.round(Number(opts2.viewport.width) || 0)));
          const h = Math.max(100, Math.min(5000, Math.round(Number(opts2.viewport.height) || 0)));
          if (w >= 100 && h >= 100) {
            await tab2.page.setViewportSize({ width: w, height: h });
            s2.envViewport = { width: w, height: h };
          }
        }
        if (opts2.user_agent !== undefined) {
          const ua = String(opts2.user_agent);
          if (ua)
            await tab2.cdp.send("Emulation.setUserAgentOverride", { userAgent: ua });
          else
            await tab2.cdp.send("Emulation.setUserAgentOverride", { userAgent: "" }).catch(() => {});
          s2.envUserAgent = ua || undefined;
        }
        if (opts2.locale !== undefined) {
          try {
            await tab2.cdp.send("Emulation.setLocaleOverride", { locale: String(opts2.locale) });
          } catch (e) {
            throw new BrowserError(ErrorCodes.INTERNAL, `setLocaleOverride 失败：${String(e?.message ?? e).slice(0, 120)}`);
          }
          s2.envLocale = String(opts2.locale);
        }
        if (opts2.timezone !== undefined) {
          try {
            await tab2.cdp.send("Emulation.setTimezoneOverride", { timezoneId: String(opts2.timezone) });
          } catch (e) {
            throw new BrowserError(ErrorCodes.INTERNAL, `setTimezoneOverride 失败：${String(e?.message ?? e).slice(0, 120)}`);
          }
          s2.envTimezone = String(opts2.timezone);
        }
        if (opts2.color_scheme !== undefined) {
          const cs = opts2.color_scheme === "light" || opts2.color_scheme === "dark" ? opts2.color_scheme : null;
          await tab2.page.emulateMedia({ colorScheme: cs }).catch(() => {});
        }
        if (opts2.offline !== undefined) {
          const off = !!opts2.offline;
          await tab2.cdp.send("Network.emulateNetworkConditions", { offline: off, latency: 0, downloadThroughput: off ? 0 : -1, uploadThroughput: off ? 0 : -1 });
          s2.envOffline = off;
        }
        if (opts2.throttle !== undefined) {
          const t = opts2.throttle ?? {};
          const dl = Math.max(0, Number(t.downloadKbps ?? 0)) * 1024 / 8;
          const ul = Math.max(0, Number(t.uploadKbps ?? 0)) * 1024 / 8;
          const lat = Math.max(0, Number(t.latencyMs ?? 0));
          await tab2.cdp.send("Network.emulateNetworkConditions", { offline: false, latency: lat, downloadThroughput: dl > 0 ? dl : -1, uploadThroughput: ul > 0 ? ul : -1 });
          s2.envThrottle = { downloadKbps: t.downloadKbps, uploadKbps: t.uploadKbps, latencyMs: lat };
        }
        if (opts2.http_auth) {
          try {
            await s2.context.setHTTPCredentials({ username: String(opts2.http_auth.username), password: String(opts2.http_auth.password) });
          } catch (e) {
            throw new BrowserError(ErrorCodes.INTERNAL, `setHTTPCredentials 失败：${String(e?.message ?? e).slice(0, 120)}`);
          }
          s2.envHttpAuth = true;
        }
        if (opts2.clear_http_auth) {
          try {
            await s2.context.setHTTPCredentials(null);
          } catch {}
          s2.envHttpAuth = false;
        }
      } catch (e) {
        if (e instanceof BrowserError)
          throw e;
        throw new BrowserError(ErrorCodes.INTERNAL, `browser_env 设置失败：${String(e?.message ?? e).slice(0, 160)}`);
      }
      s2.toolCalls++;
    }
    const vp = tab2.page.viewportSize?.() ?? null;
    let ua = "";
    try {
      ua = await tab2.page.evaluate(() => navigator.userAgent);
    } catch {}
    let colorScheme = "";
    try {
      colorScheme = await tab2.page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    } catch {}
    let tz = "";
    try {
      tz = await tab2.page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {}
    let locale = "";
    try {
      locale = await tab2.page.evaluate(() => navigator.language);
    } catch {}
    return { viewport: vp, userAgent: ua.slice(0, 300), locale, timezone: tz, colorScheme, offline: !!s2.envOffline, throttle: s2.envThrottle ?? null, httpAuth: !!s2.envHttpAuth };
  };
  proto.inspect = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const sel = opts2.selector || opts2.ref || "";
    if (!sel)
      throw new BrowserError(ErrorCodes.BAD_PARAMS, "需要 ref（@eN）或 selector");
    let r;
    const src = inspectElementInPage.toString();
    if (String(sel).startsWith("@")) {
      const steps = await Promise.resolve().then(() => (init_steps(), {}));
      const res = await resolveRef(tab2, sel);
      let info = null;
      if (res.oopif) {
        info = await res.oopif.frame.evaluate((arg) => {
          try {
            const fn = (0, eval)("(" + arg.code + ")");
            return fn(arg.el);
          } catch {
            return null;
          }
        }, { code: src, el: res.oopif.handle }).catch(() => null);
      } else {
        const objectId = await getObjectId(tab2, res.entry, res.worldId);
        const rr = await tab2.cdp.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(){ return (${src})(this); }`, returnByValue: true });
        info = rr?.result?.value;
      }
      if (!info)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `无法读取 ${sel} 的元素信息`);
      r = { ref: sel, ...info };
      s2.toolCalls++;
      return r;
    }
    r = await tab2.page.evaluate((arg) => {
      try {
        const el = document.querySelector(arg.selector);
        if (!el)
          return null;
        const fn = (0, eval)("(" + arg.code + ")");
        return fn(el);
      } catch {
        return null;
      }
    }, { code: src, selector: String(sel) }).catch(() => null);
    if (!r)
      throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`);
    s2.toolCalls++;
    return { selector: sel, ...r };
  };
  proto.forms = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const op = opts2.op ?? "list";
    const frameId = (await tab2.cdp.send("Page.getFrameTree")).frameTree.frame.id;
    const world = tab2.snapshot?.isolatedWorlds.get(frameId) ?? (await tab2.cdp.send("Page.createIsolatedWorld", { frameId, worldName: "dsh-aib-forms", grantUniveralAccess: false })).executionContextId;
    const evalIn = async (expr, returnByValue = true) => {
      const r = await tab2.cdp.send("Runtime.evaluate", { contextId: world, expression: expr, returnByValue, awaitPromise: true });
      if (r?.exceptionDetails)
        throw new BrowserError(ErrorCodes.INTERNAL, `表单脚本出错：${String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? "").slice(0, 300)}`);
      return r?.result;
    };
    const info = (await evalIn(`(${FORMS_FN})(${JSON.stringify(op === "fill" ? "list" : op)})`))?.value ?? { forms: [], signals: {}, hints: [] };
    const attachRefs = (fields) => {
      if (!tab2.snapshot)
        return;
      const refs = [...tab2.snapshot.refs.values()];
      const used = new Set;
      const nrm = (s2) => String(s2 ?? "").replace(/\s+/g, " ").trim().toLowerCase().replace(/[:：]\s*$/, "");
      const roleOfField = (f) => f.tag === "select" ? f.multiple ? "listbox" : "combobox" : f.tag === "textarea" ? "textbox" : f.type === "checkbox" ? "checkbox" : f.type === "radio" ? "radio" : f.type === "submit" || f.type === "button" ? "button" : "textbox";
      for (const f of fields) {
        const role = roleOfField(f);
        const cands = refs.filter((e) => e.role === role && !used.has(e.ref));
        const keys = [f.label, f.placeholder, f.name, f.id].filter(Boolean).map(nrm).filter(Boolean);
        let hit;
        for (const k of keys) {
          const m = cands.filter((e) => {
            const n = nrm(e.name);
            return n && (n === k || n.startsWith(k));
          });
          if (m.length === 1) {
            hit = m[0].ref;
            break;
          }
        }
        if (!hit)
          for (const k of keys) {
            const m = cands.filter((e) => nrm(e.name).includes(k));
            if (m.length === 1) {
              hit = m[0].ref;
              break;
            }
          }
        if (hit) {
          f.ref = hit;
          used.add(hit);
        }
      }
    };
    for (const f of info.forms ?? [])
      attachRefs(f.fields ?? []);
    if (op === "list" || op === "validate") {
      s2.toolCalls++;
      return { op, ...info };
    }
    const valuesIn = opts2.values ?? {};
    const entries = Array.isArray(valuesIn) ? valuesIn.map((x) => ({ key: String(x.label ?? x.name ?? x.ref ?? ""), value: x.value })) : Object.entries(valuesIn).map(([k, v]) => ({ key: String(k), value: v }));
    if (!entries.length)
      throw new BrowserError(ErrorCodes.BAD_PARAMS, "browser_forms fill 需要 values（{label: value} 或 [{label|name|ref, value}]）");
    const ptrs = (await evalIn(`(${FORM_POINTERS_FN})()`))?.value ?? [];
    const normL = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase().replace(/[:：]$/, "");
    const filled = [];
    const steps = await Promise.resolve().then(() => (init_steps(), {}));
    for (const e of entries) {
      const k = normL(e.key);
      const kBase = k.replace(/\s*[*＊]$/, "").trim();
      const labelHit = (p) => {
        const L = normL(p.label);
        return L && (L === k || L === kBase);
      };
      let idx = ptrs.findIndex(labelHit);
      if (idx < 0)
        idx = ptrs.findIndex((p) => normL(p.name) === k || normL(p.id) === k);
      if (idx < 0)
        idx = ptrs.findIndex((p) => {
          const L = normL(p.label);
          return L && k && (L.includes(k) || k.includes(L));
        });
      if (idx < 0)
        idx = ptrs.findIndex((p) => {
          const L = normL(p.label).replace(/\s*[*＊].*$/, "");
          return L && kBase && (L === kBase || L.includes(kBase));
        });
      if (idx < 0) {
        filled.push({ key: e.key, ok: false, reason: "找不到字段" });
        continue;
      }
      const p = ptrs[idx];
      const objRes = await evalIn(`window.__aibf[${idx}]`, false);
      const objectId = objRes?.objectId;
      if (!objectId) {
        filled.push({ label: p.label, name: p.name, key: e.key, ok: false, reason: "无法取得字段句柄" });
        continue;
      }
      try {
        if (p.type === "checkbox" || p.type === "radio") {
          await checkObjectByHandle(tab2, objectId, !!e.value);
        } else if (p.type === "select") {
          await selectObjectByHandle(tab2, objectId, String(e.value ?? ""));
        } else {
          await fillObjectByHandle(tab2, objectId, String(e.value ?? ""), "fill");
        }
        filled.push({ label: p.label || undefined, name: p.name || undefined, key: e.key, ok: true });
      } catch (err) {
        filled.push({ label: p.label || undefined, name: p.name || undefined, key: e.key, ok: false, reason: String(err?.message ?? err).slice(0, 200) });
      }
    }
    s2.toolCalls++;
    return { op, ok: filled.every((x) => x.ok), filled, url: tab2.page.url() };
  };
  proto.extract = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    const op = opts2.op ?? "meta";
    const frameId = (await tab2.cdp.send("Page.getFrameTree")).frameTree.frame.id;
    const world = tab2.snapshot?.isolatedWorlds.get(frameId) ?? (await tab2.cdp.send("Page.createIsolatedWorld", { frameId, worldName: "dsh-aib-extract", grantUniveralAccess: false })).executionContextId;
    const evalIn = async (expr) => {
      const r = await tab2.cdp.send("Runtime.evaluate", { contextId: world, expression: expr, returnByValue: true, awaitPromise: true });
      if (r?.exceptionDetails)
        throw new BrowserError(ErrorCodes.INTERNAL, `抽取脚本出错：${String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? "").slice(0, 300)}`);
      return r?.result?.value;
    };
    const clip = (v, n = 16384) => {
      const j = JSON.stringify(v);
      if (j.length <= n)
        return v;
      return { truncated: true, preview: j.slice(0, n) };
    };
    let data;
    if (op === "jsonld")
      data = await evalIn(`(${EXTRACT_JSONLD_FN})()`);
    else if (op === "meta")
      data = await evalIn(`(${EXTRACT_META_FN})()`);
    else if (op === "feeds")
      data = await evalIn(`(${EXTRACT_FEEDS_FN})()`);
    else if (op === "tables") {
      const t = await evalIn(`(${EXTRACT_TABLES_FN})()`);
      data = (t ?? []).map((x, i) => ({ index: i, caption: x.caption || "", headers: x.rows?.[0] ?? [], rows: Math.max(0, (x.rows?.length ?? 0) - 1), cols: x.rows?.[0]?.length ?? 0 }));
    } else if (op === "table") {
      const within = opts2.within ? String(opts2.within).replace(/^@.*$/, "__NAV__") : "";
      if (opts2.within && String(opts2.within).startsWith("@"))
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "table 的 within 暂只支持 CSS 选择器");
      const t = await evalIn(`(() => { const t = (${EXTRACT_TABLES_FN})(); ${within ? `const root = document.querySelector(${JSON.stringify(within)}); if (!root) return null;` : ""} return t[${Number(opts2.index ?? 0)}] ?? null })()`);
      if (within && t === null)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到 within 选择器：${opts2.within}`);
      if (!t)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `没有第 ${Number(opts2.index ?? 0)} 个表格（共 ${(await evalIn(`(${EXTRACT_TABLES_FN})()`) ?? []).length} 个）`);
      data = { headers: t.rows?.[0] ?? [], rows: (t.rows ?? []).slice(1), caption: t.caption || "" };
    } else if (op === "fields") {
      if (!opts2.fields || typeof opts2.fields !== "object")
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "fields 抽取需要 fields：{name: {selector, attr?, regex?, all?}}");
      if (opts2.within && String(opts2.within).startsWith("@"))
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "fields 的 within 暂只支持 CSS 选择器");
      const r = await evalIn(`(${EXTRACT_FIELDS_FN})(${JSON.stringify({ fields: opts2.fields, within: opts2.within ? String(opts2.within) : "" })})`);
      if (!r?.ok)
        throw new BrowserError(r?.reason?.startsWith("bad selector") ? ErrorCodes.BAD_PARAMS : ErrorCodes.NOT_FOUND, `fields 抽取失败：${r?.reason ?? "未知"}${r?.field ? `（字段 ${r.field}）` : ""}`);
      data = { rows: r.rows, counts: r.counts };
    } else
      throw new BrowserError(ErrorCodes.BAD_PARAMS, `未知 op：${op}`);
    const out = { op, url: tab2.page.url(), data: clip(data) };
    if (opts2.save) {
      let rows, headers;
      if (op === "table") {
        headers = data.headers;
        rows = [data.headers, ...data.rows];
      } else if (op === "fields") {
        rows = data.rows;
        const ks = new Set;
        for (const r of rows ?? [])
          for (const k of Object.keys(r ?? {}))
            ks.add(k);
        headers = [...ks];
      } else if (op === "tables") {
        rows = data;
        headers = ["index", "caption", "headers", "rows", "cols"];
      }
      const csv = (opts2.format ?? (op === "table" || op === "fields" || op === "tables" ? "json" : "json")) === "csv";
      const ext = csv ? "csv" : "json";
      let fname;
      if (typeof opts2.save === "string" && opts2.save.trim()) {
        fname = opts2.save.trim().replace(/[^\w.\-]+/g, "_").replace(/^\.+/, "").slice(0, 80) || op;
        if (!/\.(json|csv)$/i.test(fname))
          fname += "." + ext;
      } else
        fname = `${op}-${Date.now()}.${ext}`;
      const dir = ensureDir(paths().exports);
      if (fname.includes(".."))
        fname = fname.replace(/\.\.+/g, ".");
      const outPath = join6(dir, fname);
      let content = "";
      if (csv && rows) {
        const esc = (v) => {
          const s2 = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
          return /[",\n]/.test(s2) ? '"' + s2.replace(/"/g, '""') + '"' : s2;
        };
        const head = headers && headers.length ? headers : [...new Set(rows.flatMap((r) => Object.keys(r ?? {})))];
        content = (head.length ? [head, ...rows.map((r) => Array.isArray(r) ? r : head.map((h) => r?.[h]))] : rows).map((r) => (Array.isArray(r) ? r : [r]).map(esc).join(",")).join(`
`);
      } else
        content = JSON.stringify(data, null, 1);
      if (Buffer.byteLength(content, "utf8") > 2097152)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "导出内容超过 2MB 上限；先用 index / within / fields 限定范围");
      const { writeFileSync } = await import("node:fs");
      writeFileSync(outPath, content, "utf8");
      out.saved = { path: outPath, bytes: Buffer.byteLength(content, "utf8"), format: csv ? "csv" : "json" };
    }
    s2.toolCalls++;
    return out;
  };
}
function summarizeHumanInput(events) {
  const kinds = new Map;
  let chars = 0;
  for (const ev of events) {
    if (!ev || typeof ev !== "object")
      continue;
    if (ev.type === "text")
      chars += String(ev.text ?? "").length;
    else if (ev.type === "key") {
      if (ev.action !== "up")
        kinds.set("key", (kinds.get("key") ?? 0) + 1);
    } else if (ev.type === "mouse") {
      if (ev.action === "wheel")
        kinds.set("wheel", (kinds.get("wheel") ?? 0) + 1);
      else if (ev.action === "down" || ev.action === "up")
        kinds.set("mouse", (kinds.get("mouse") ?? 0) + 1);
    }
  }
  const parts = [];
  if (kinds.get("mouse"))
    parts.push(`点击/拖动×${kinds.get("mouse")}`);
  if (kinds.get("wheel"))
    parts.push(`滚轮×${kinds.get("wheel")}`);
  if (kinds.get("key"))
    parts.push(`按键×${kinds.get("key")}`);
  if (chars)
    parts.push(`输入 ${chars} 字符`);
  return `human: ${parts.join("，") || "输入"}（不记录明文）`;
}
function normalizePanelUrl(raw) {
  let u = raw.trim();
  if (!u)
    throw new BrowserError(ErrorCodes.BAD_PARAMS, "URL 为空");
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) {
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u);
    u = (isLocal ? "http://" : "https://") + u;
  }
  return u;
}
function keyToVk(key) {
  if (key.length === 1) {
    const c2 = key.toUpperCase().charCodeAt(0);
    if (c2 >= 48 && c2 <= 90)
      return c2;
  }
  const map = {
    Enter: 13,
    Tab: 9,
    Escape: 27,
    Backspace: 8,
    Delete: 46,
    " ": 32,
    Space: 32,
    ArrowLeft: 37,
    ArrowUp: 38,
    ArrowRight: 39,
    ArrowDown: 40,
    Home: 36,
    End: 35,
    PageUp: 33,
    PageDown: 34,
    Shift: 16,
    Control: 17,
    Alt: 18,
    Meta: 91,
    F1: 112,
    F2: 113,
    F3: 114,
    F4: 115,
    F5: 116,
    F6: 117,
    F7: 118,
    F8: 119,
    F9: 120,
    F10: 121,
    F11: 122,
    F12: 123
  };
  return map[key] ?? 0;
}
function inspectElementInPage(el) {
  const attrs = {};
  try {
    for (const a of Array.from(el.attributes || []))
      attrs[a.name] = String(a.value).slice(0, 200);
  } catch {}
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { x: 0, y: 0, width: 0, height: 0 };
  const cs = getComputedStyle(el);
  const vis = !(cs.display === "none" || cs.visibility === "hidden" || r.width <= 0 || r.height <= 0);
  const tag = String(el.tagName || "").toLowerCase();
  const role = el.getAttribute && el.getAttribute("role") || (tag === "button" ? "button" : tag === "a" ? "link" : tag === "input" || tag === "textarea" ? el.type === "password" ? "password" : el.type === "checkbox" ? "checkbox" : el.type === "radio" ? "radio" : "textbox" : "") || "";
  const name = String(el.getAttribute && (el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || el.innerText || el.id) || "").trim().replace(/\s+/g, " ").slice(0, 100);
  const escAttr = (v) => String(v).replace(/"/g, "&quot;");
  let selector = "";
  const id = el.id || "";
  if (id && /^[A-Za-z_][\w-]*$/.test(id) && document.querySelectorAll("#" + id).length === 1)
    selector = "#" + id;
  else if (attrs["data-testid"])
    selector = '[data-testid="' + escAttr(attrs["data-testid"]) + '"]';
  else if (attrs["data-test"])
    selector = '[data-test="' + escAttr(attrs["data-test"]) + '"]';
  else if (attrs.name && document.querySelectorAll(tag + '[name="' + escAttr(attrs.name) + '"]').length === 1)
    selector = tag + '[name="' + escAttr(attrs.name) + '"]';
  else if (attrs["aria-label"] && document.querySelectorAll('[aria-label="' + escAttr(attrs["aria-label"]) + '"]').length === 1)
    selector = '[aria-label="' + escAttr(attrs["aria-label"]) + '"]';
  else {
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 4 && cur !== document.body) {
      const t = cur.tagName.toLowerCase();
      const cls = String(cur.getAttribute && cur.getAttribute("class") || "").trim().split(/\s+/).filter((c2) => c2 && c2.length < 40 && !/\d{3,}|active|hover|focus|selected|open|show|hidden/i.test(c2)).slice(0, 1)[0];
      let part = t + (cls ? "." + cls : "");
      const parent = cur.parentElement;
      if (parent) {
        const sibs = Array.from(parent.children).filter((c2) => c2.tagName === cur.tagName);
        if (sibs.length > 1)
          part += ":nth-of-type(" + (sibs.indexOf(cur) + 1) + ")";
      }
      parts.unshift(part);
      cur = parent;
      depth++;
    }
    selector = parts.join(" > ");
  }
  let contextText = "";
  try {
    const parent = el.closest && el.closest("label, li, td, th, p, div, section, article");
    contextText = String((parent ? parent.innerText : el.innerText) || "").trim().replace(/\s+/g, " ").slice(0, 120);
  } catch {}
  const form = el.closest ? el.closest("form") : null;
  const focused = el === document.activeElement;
  return {
    role,
    name,
    tag,
    id,
    className: String(attrs.class || "").slice(0, 120),
    attributes: attrs,
    type: attrs.type || null,
    href: attrs.href || null,
    rect: { x: Math.round(r.left * 10) / 10, y: Math.round(r.top * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 },
    visible: !!vis,
    disabled: !!el.disabled,
    required: !!el.required,
    readonly: !!el.readOnly,
    checked: el.type === "checkbox" || el.type === "radio" ? !!el.checked : undefined,
    editable: !!el.isContentEditable,
    focused: !!focused,
    inForm: !!form,
    inPasswordForm: !!(form && form.querySelector && form.querySelector("input[type=password]")),
    selector,
    context: contextText
  };
}

// packages/daemon/src/session.ts
class SessionManager {
  sessions = new Map;
  kernel;
  pushEvent;
  kernelRestarts = 0;
  lastKernelDrop;
  constructor(kernel, events) {
    this.kernel = kernel;
    this.pushEvent = events;
    kernel.onDisconnected = () => {
      this.kernelRestarts++;
      this.lastKernelDrop = { ts: Date.now(), reason: "kernel disconnected" };
      const ids = [...this.sessions.keys()];
      for (const id of ids) {
        const s2 = this.sessions.get(id);
        if (!s2)
          continue;
        for (const [rid, p] of s2.pendingConfirms) {
          try {
            p.resolve(false);
          } catch {}
          s2.pendingConfirms.delete(rid);
        }
        this.settleHandoff(s2, { resumed: false });
        this.settleAsk(s2, { answered: false, timedOut: true });
        for (const t of s2.tabs) {
          try {
            t.screencastCtl.release();
          } catch {}
        }
      }
      this.sessions.clear();
      this.pushEvent?.({ event: "kernel.state", params: { restarts: this.kernelRestarts, ts: Date.now() } });
      for (const id of ids)
        this.pushEvent?.({ event: "session.state", params: { sessionId: id, paused: false, kernelRestarted: true, dropped: true } });
    };
  }
  list() {
    return [...this.sessions.values()].map((s2) => this.info(s2));
  }
  info(s2) {
    return {
      sessionId: s2.sessionId,
      tabs: s2.tabs.map((t) => ({ id: t.id, url: t.page.url(), title: this.titleOf(t), active: t === s2.activeTab })),
      activeTab: s2.activeTab?.id,
      paused: s2.paused,
      createdAt: s2.createdAt,
      lastUsedAt: s2.lastUsedAt,
      toolCalls: s2.toolCalls
    };
  }
  get(sessionId2) {
    return this.sessions.get(sessionId2);
  }
  async ensure(sessionId2) {
    const existing = this.sessions.get(sessionId2);
    if (existing) {
      existing.lastUsedAt = Date.now();
      return existing;
    }
    await this.kernel.ensure();
    const context = await this.kernel.newContext();
    const s2 = {
      sessionId: sessionId2,
      context,
      tabs: [],
      paused: false,
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
      toolCalls: 0,
      tabCounter: 0,
      policy: defaultPolicy(),
      pendingConfirms: new Map,
      humanActions: 0,
      downloads: []
    };
    this.sessions.set(sessionId2, s2);
    return s2;
  }
  async close(sessionId2) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return false;
    this.sessions.delete(sessionId2);
    for (const [id, p] of s2.pendingConfirms) {
      try {
        p.resolve(false);
      } catch {}
      s2.pendingConfirms.delete(id);
    }
    this.settleHandoff(s2, { resumed: false });
    this.settleAsk(s2, { answered: false });
    for (const t of s2.tabs) {
      try {
        t.screencastCtl.release();
      } catch {}
    }
    s2.lastClosedAt = Date.now();
    try {
      await s2.context.close();
    } catch {}
    return true;
  }
  settleHandoff(s2, r) {
    const h = s2.handoff;
    if (!h)
      return;
    s2.handoff = undefined;
    if (h.timer)
      clearTimeout(h.timer);
    const elapsedMs = Date.now() - h.createdAt;
    try {
      h.resolve({ resumed: r.resumed, note: r.note, elapsedMs, timedOut: r.timedOut });
    } catch {}
  }
  settleAsk(s2, r) {
    const a = s2.ask;
    if (!a)
      return;
    s2.ask = undefined;
    if (a.timer)
      clearTimeout(a.timer);
    const elapsedMs = Date.now() - a.createdAt;
    try {
      a.resolve({ ...r, elapsedMs });
    } catch {}
  }
  titleOf(t) {
    try {
      return t.page._lastTitle ?? "";
    } catch {
      return "";
    }
  }
  async newTab(s2, url) {
    const creating = this.__creatingPages ??= new Set;
    const pagePromise = this.kernel.newPage(s2.context);
    const page = await pagePromise;
    creating.add(page);
    setTimeout(() => creating.delete(page), 1500);
    return this.bindPage(s2, page, url);
  }
  async adoptPage(s2, page) {
    if (s2.tabs.some((x) => x.page === page))
      return;
    try {
      if (page.isClosed?.())
        return;
    } catch {}
    try {
      return await this.bindPage(s2, page);
    } catch {
      return;
    }
  }
  async bindPage(s2, page, url) {
    const cdp = await this.kernel.cdp(page);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("DOM.enable");
    try {
      await cdp.send("Emulation.setLocaleOverride", { locale: s2.envLocale ?? "zh-CN" });
    } catch {}
    try {
      await cdp.send("Emulation.setTimezoneOverride", { timezoneId: s2.envTimezone ?? "Asia/Shanghai" });
    } catch {}
    if (s2.envUserAgent) {
      try {
        await cdp.send("Emulation.setUserAgentOverride", { userAgent: s2.envUserAgent });
      } catch {}
    }
    const id = `t${++s2.tabCounter}`;
    const sc = createScreencast();
    const tab2 = {
      id,
      page,
      cdp,
      journal: createJournal(),
      net: createNetState(),
      screencast: sc,
      screencastCtl: { acquire: async () => {}, release: async () => {}, ensureStarted: async () => {}, isActive: () => false }
    };
    tab2.screencastCtl = installScreencast(sc, cdp, (frame) => {
      this.pushEvent?.({ event: "page.screencast", params: { sessionId: s2.sessionId, tab: tab2.id, data: frame.data, mime: frame.mime, ts: frame.ts, seq: frame.seq, width: frame.width, height: frame.height } });
    });
    page.on("close", () => {
      tab2.closedAt = Date.now();
      sc.active = false;
      sc.frame = undefined;
      sc.refCount = 0;
      const idx = s2.tabs.indexOf(tab2);
      if (idx >= 0) {
        s2.tabs.splice(idx, 1);
        if (s2.activeTab === tab2)
          s2.activeTab = s2.tabs[s2.tabs.length - 1];
        this.pushEvent?.({ event: "session.state", params: { sessionId: s2.sessionId, paused: s2.paused, tabs: s2.tabs.length } });
      }
    });
    const onContextPage = (p) => {
      if (s2.tabs.some((x) => x.page === p))
        return;
      if (this.__creatingPages?.has(p))
        return;
      this.adoptPage(s2, p).catch(() => {});
    };
    if (!s2.__contextHooked) {
      s2.__contextHooked = true;
      s2.context.on?.("page", onContextPage);
      s2.context.once?.("close", () => {
        try {
          s2.context.off?.("page", onContextPage);
        } catch {}
      });
    }
    attachTabEvents({ ...tab2, onNavigate: () => {
      tab2.snapshot = undefined;
    } }, cdp);
    try {
      await cdp.send("Network.enable", { maxTotalBufferSize: 8000000, maxResourceBufferSize: 4000000 });
    } catch {}
    setBlockPattern(cdp, tab2.net, "clear");
    page.on("dialog", (d) => {
      tab2.pendingDialog = { type: d.type(), message: d.message(), accepted: true };
      tab2.journal.push("dialog", `${d.type()}: ${d.message().slice(0, 120)}`);
      d.accept().catch(() => {});
    });
    page.on("download", (d) => {
      (async () => {
        const rec = { id: randomBytes(4).toString("hex"), ts: Date.now(), tab: tab2.id, suggestedFilename: d.suggestedFilename(), url: String(d.url?.() ?? ""), state: "pending" };
        s2.downloads.push(rec);
        if (s2.downloads.length > 100)
          s2.downloads.splice(0, s2.downloads.length - 100);
        try {
          const base = paths().downloads;
          ensureDir(base);
          const safe = String(d.suggestedFilename() || "download").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 120);
          const out = join7(base, `${Date.now()}-${rec.id}-${safe}`);
          let p;
          let failure;
          try {
            const dl = await d.path?.();
            p = dl ? String(dl) : undefined;
          } catch (e1) {
            failure = String(e1?.message ?? e1);
          }
          if (!p) {
            await d.saveAs(out);
            p = out;
            failure = undefined;
          }
          tab2.pendingDownload = { suggestedFilename: d.suggestedFilename(), path: p };
          rec.path = p;
          rec.state = "done";
          try {
            rec.bytes = (await import("node:fs")).statSync(p).size;
          } catch {}
          tab2.journal.push("download", `${d.suggestedFilename()} → ${p}`);
        } catch (e) {
          rec.state = "failed";
          rec.error = String(e?.message ?? e);
          tab2.journal.push("download", `${d.suggestedFilename()} 失败：${rec.error}`);
        }
      })();
    });
    page.on("framenavigated", () => {
      tab2.snapshot = undefined;
    });
    s2.tabs.push(tab2);
    s2.activeTab = tab2;
    if (url)
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
    return tab2;
  }
  active(s2) {
    if (!s2.activeTab) {
      const everHad = s2.tabCounter > 0 || !!s2.lastTabClosedAt;
      throw new BrowserError(everHad ? ErrorCodes.TAB_CLOSED : ErrorCodes.NOT_FOUND, everHad ? '标签页已关闭（会话里已没有打开的标签页）；需要时重新 browser_open 或 browser_tabs({op:"new"}) 后再操作' : "该会话还没有打开的标签页；先调用 browser_open");
    }
    return s2.activeTab;
  }
  tab(s2, id) {
    if (!id)
      return this.active(s2);
    const t = s2.tabs.find((x) => x.id === id);
    if (!t) {
      const closed = s2.closedTabs?.get(id);
      if (closed) {
        throw new BrowserError(ErrorCodes.TAB_CLOSED, `标签页 ${id} 已关闭（${closed.url || "about:blank"}）；请重新 browser_open 或用 browser_tabs({op:"list"}) 看当前标签`, { tab: id, url: closed.url, closedAt: closed.closedAt });
      }
      throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到标签页 ${id}`);
    }
    return t;
  }
  async open(p) {
    const s2 = await this.ensure(p.sessionId);
    assertHttpUrl2(p.url);
    assertUrlAllowed(p.url, s2.policy);
    let tab2;
    if (p.newTab) {
      tab2 = await this.newTab(s2);
    } else if (s2.activeTab && s2.activeTab.page.url() === "about:blank" && s2.tabs.length === 1) {
      tab2 = s2.activeTab;
    } else if (!s2.activeTab) {
      tab2 = await this.newTab(s2);
    } else {
      tab2 = s2.activeTab;
    }
    await tab2.page.goto(p.url, {
      waitUntil: p.waitUntil === "domcontentloaded" ? "domcontentloaded" : "load",
      timeout: p.timeoutMs ?? 45000
    });
    if (p.waitUntil === "network") {
      await this.settle(tab2, "dom");
      await this.waitNetworkIdle(tab2, 500, Math.min(15000, (p.timeoutMs ?? 45000) - 1000));
    } else {
      await this.settle(tab2, "dom");
    }
    const snap = await this.observe(s2, tab2, "outline", undefined, 3000);
    s2.toolCalls++;
    return {
      tab: tab2.id,
      sid: snap.sid,
      url: snap.url,
      title: snap.title,
      status: snap.status,
      text: snap.text,
      truncated: snap.truncated,
      bytes: snap.bytes,
      elementCount: snap.elementCount,
      folded: snap.folded
    };
  }
  async observe(s2, tab2, detail = "outline", within, budget, cursor, delta = false) {
    const { snap, elements } = await takeSnapshotWithElements({ page: tab2.page, cdp: tab2.cdp, tab: tab2.id, detail, within, budget, previous: tab2.snapshot, cursor, delta });
    if (!cursor) {
      tab2.snapshot = snap;
      tab2.lastElements = elements;
    }
    try {
      tab2.lastUrl = tab2.page.url();
      tab2.lastTitle = await tab2.page.title();
      tab2.page._lastTitle = tab2.lastTitle;
    } catch {}
    return snap;
  }
  async snapshot(sessionId2, opts2 = {}) {
    const s2 = await this.ensure(sessionId2);
    const tab2 = this.tab(s2, opts2.tab);
    s2.toolCalls++;
    const snap = await this.observe(s2, tab2, opts2.detail ?? "outline", opts2.within, opts2.budget, opts2.cursor, !!opts2.delta);
    if (opts2.cursor) {
      return { ...snap, sid: tab2.snapshot?.sid ?? snap.sid };
    }
    return snap;
  }
  async settle(tab2, mode = "dom", quietMs = 300, timeoutMs2 = 5000) {
    if (mode === "none")
      return;
    try {
      await tab2.page.evaluate(`(async (quiet, max) => {
          const t0 = performance.now();
          let last = t0;
          const obs = new MutationObserver(() => { last = performance.now(); });
          obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
          while (performance.now() - last < quiet && performance.now() - t0 < max) { await new Promise(r => setTimeout(r, 50)); }
          obs.disconnect();
        })(${quietMs}, ${timeoutMs2})`);
    } catch {}
    if (mode === "network")
      await this.waitNetworkIdle(tab2, quietMs + 200, timeoutMs2);
  }
  async waitNetworkIdle(tab2, quietMs = 500, timeoutMs2 = 5000) {
    const deadline2 = Date.now() + timeoutMs2;
    while (Date.now() < deadline2) {
      const last = tab2.net.lastActivityAt ?? 0;
      const inflight = tab2.net.order.filter((r) => !r.finished && !r.failed && Date.now() - r.ts < 30000).length;
      if (inflight === 0 && Date.now() - last >= quietMs)
        return true;
      await new Promise((r) => setTimeout(r, 60));
    }
    return false;
  }
  async confirmHints(tab2, step) {
    const ref = step.ref;
    const loc = step.target;
    if (!ref && loc && typeof loc === "object") {
      try {
        const steps = await Promise.resolve().then(() => (init_steps(), {}));
        const t = await resolveLocator(tab2, loc, 800);
        if (t.kind === "oopif") {
          const h = await t.oopif.handle.evaluate((el) => {
            const a = el.closest ? el.closest("a") : null;
            const f = el.closest ? el.closest("form") : null;
            return { name: String(el.innerText || el.getAttribute("aria-label") || el.getAttribute("value") || "").trim().slice(0, 80), href: a ? a.href || "" : "", download: !!(a && a.hasAttribute("download")) || !!el.hasAttribute("download"), inPasswordForm: !!(f && f.querySelector("input[type=password]")) };
          }).catch(() => {
            return;
          });
          return h ?? { name: t.matched?.name };
        }
        return await describeTargetForConfirm(tab2, t);
      } catch {
        return;
      }
    }
    if (!ref) {
      if (step.type === "press" && step.key === "Enter" && tab2.snapshot) {
        try {
          const r = await tab2.page.evaluate(() => {
            const el = document.activeElement;
            if (!el)
              return;
            const f = el.closest && el.closest("form");
            return { name: el.innerText?.slice(0, 60) || el.getAttribute("placeholder") || el.getAttribute("aria-label") || "", inPasswordForm: !!(f && f.querySelector("input[type=password]")) };
          });
          return r;
        } catch {
          return;
        }
      }
      return;
    }
    if (!tab2.snapshot)
      return;
    const entry = tab2.snapshot.refs.get(ref);
    if (!entry)
      return;
    try {
      await Promise.resolve().then(() => init_inject());
      const decl = FIND_BY_INDEX_FN.trim().replace(/^\(idx,\s*gen\)\s*=>/, "function(idx, gen)");
      const objectId = await tab2.cdp.send("Runtime.callFunctionOn", {
        functionDeclaration: decl,
        executionContextId: tab2.snapshot.isolatedWorlds.get(entry.frameId),
        arguments: [{ value: entry.idx }, { value: tab2.snapshot.gen }],
        returnByValue: false
      });
      const id = objectId?.result?.objectId;
      if (!id)
        return;
      const r = await tab2.cdp.send("Runtime.callFunctionOn", {
        objectId: id,
        functionDeclaration: `function(){
          const el = this;
          const a = el.closest ? el.closest('a') : null;
          const f = el.closest ? el.closest('form') : null;
          const name = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('value') || '').trim().slice(0, 80);
          return { name, href: a ? (a.href || '') : '', download: !!(a && a.hasAttribute('download')) || !!el.hasAttribute('download'), inPasswordForm: !!(f && f.querySelector('input[type=password]')) };
        }`,
        returnByValue: true
      });
      return r?.result?.value ?? { name: entry.name };
    } catch {
      return { name: entry.name };
    }
  }
  async act(sessionId2, params) {
    const s2 = await this.ensure(sessionId2);
    if (s2.paused)
      throw new BrowserError(ErrorCodes.PAUSED, "浏览器已暂停；用户需要先恢复（/browser resume 或面板里的恢复按钮）");
    const tab2 = this.tab(s2, params.tab);
    const approved = new Set(params.approved ?? []);
    const before = await this.captureDiffBase(tab2);
    const results = [];
    let ok2 = true;
    for (let i = 0;i < params.steps.length; i++) {
      const step = params.steps[i];
      const t02 = Date.now();
      s2.toolCalls++;
      if (s2.policy.confirmSensitive) {
        const hints = await this.confirmHints(tab2, step);
        const hit = checkSensitive(step, hints, s2.policy.extraSensitiveText);
        if (hit && !approved.has(`${i}`)) {
          const remembered = s2.policy.rememberedRules?.[hit.rule];
          if (remembered === "allow") {
            tab2.journal.push("action", `confirm auto-approved (remembered): ${hit.summary}`);
          } else if (remembered === "deny") {
            tab2.journal.push("action", `confirm auto-denied (remembered): ${hit.summary}`);
            return { ok: false, steps: results, status: "needs_confirmation", confirm: { requestId: "", stepIndex: i, type: hit.type, summary: hit.summary, rule: hit.rule, remembered: "deny" } };
          } else {
            const requestId = randomBytes(6).toString("hex");
            const confirm = { requestId, stepIndex: i, type: hit.type, summary: hit.summary, rule: hit.rule };
            this.pushEvent?.({ event: "session.confirm", params: { sessionId: sessionId2, requestId, summary: hit.summary, rule: hit.rule } });
            const approvedNow = await this.askConfirm(s2, i, step, hit, requestId);
            if (!approvedNow) {
              tab2.journal.push("action", `confirm denied: ${hit.summary}`);
              return { ok: false, steps: results, status: "needs_confirmation", confirm };
            }
            tab2.journal.push("action", `confirm approved: ${hit.summary}`);
          }
        }
      }
      const stepTimeout = Number(step.timeout_ms ?? params.timeoutMs ?? 15000) || 15000;
      try {
        const r = await performStep({ tab: tab2, session: s2, step, timeoutMs: stepTimeout });
        const res = { index: i, type: step.type, ok: true, durationMs: Date.now() - t02, ...r };
        const wf2 = step.wait_for;
        if (wf2 && typeof wf2 === "object") {
          const w = await this.waitAfterStep(tab2, wf2, stepTimeout);
          if (w.timedOut)
            res.waitTimedOut = true;
          if (w.okDesc)
            res.waitOk = w.okDesc;
        }
        const va = step.verify_after;
        if (va && typeof va === "object") {
          const v = await this.verifyAfterStep(tab2, va, stepTimeout, sessionId2);
          res.verify = v;
          if (!v.ok) {
            res.ok = false;
            res.code = ErrorCodes.ASSERT_FAILED;
            res.message = `verify_after 未通过：${v.message}`;
            if (v.report)
              res.report = v.report;
            if (step.optional === true)
              res.optional = true;
          }
        }
        results.push(res);
        this.pushEvent?.({ event: "page.action", params: { sessionId: sessionId2, tab: tab2.id, step, result: res, ts: Date.now() } });
        await this.settle(tab2, params.settle ?? "dom");
        const tgt = step.target;
        const refLabel = step.ref ?? (tgt ? "target(" + (tgt.role ?? "") + " " + (tgt.name ?? tgt.label ?? tgt.text ?? "") + ")" : step.key ?? "");
        tab2.journal.push("action", `${step.type} ${JSON.stringify(refLabel)} ${res.ok ? "ok" : "verify_after 未通过"}`);
        if (!res.ok) {
          if (step.optional === true)
            continue;
          ok2 = false;
          break;
        }
      } catch (e) {
        const code2 = e?.code ?? ErrorCodes.INTERNAL;
        const optional = step.optional === true;
        const res = { index: i, type: step.type, ok: false, code: code2, message: String(e?.message ?? e), durationMs: Date.now() - t02, ...optional ? { optional: true } : {} };
        if (e?.data && typeof e.data === "object") {
          if (Array.isArray(e.data.candidates))
            res.candidates = e.data.candidates;
          if (e.data.locator)
            res.locator = e.data.locator;
          if (e.data.obscured)
            res.obscured = true;
        }
        tab2.journal.push("action", `${step.type} failed [${code2}]${optional ? " (optional)" : ""}`);
        results.push(res);
        this.pushEvent?.({ event: "page.action", params: { sessionId: sessionId2, tab: tab2, step, result: res, ts: Date.now() } });
        if (optional)
          continue;
        ok2 = false;
        break;
      }
    }
    const diff = await this.computeDiff(tab2, before, s2);
    let snapshot;
    if (params.observe !== false) {
      const changed = !!diff && (!!diff.url || !!diff.title || !!diff.addedText || !!diff.appeared || !!diff.disappeared);
      snapshot = await this.observe(s2, tab2, params.detail ?? (changed ? "full" : "outline"));
    }
    return { ok: ok2, steps: results, status: "ok", diff, snapshot };
  }
  async verifyAfterStep(tab2, va, stepTimeout, sessionId2) {
    await Promise.resolve().then(() => init_assert_core());
    const timeout = Number(va.timeout_ms ?? Math.min(stepTimeout, 5000)) || 5000;
    const r = await runChecksUntil(tab2, va, timeout);
    if (r.ok)
      return r;
    let report;
    try {
      report = await buildEvidence(tab2, { checks: r.checks, message: r.message, sessionId: sessionId2, sid: tab2.snapshot?.sid, title: tab2.lastTitle ?? "" });
    } catch {}
    return { ...r, ...report ? { report } : {} };
  }
  async waitAfterStep(tab, wf, timeoutMs) {
    if (wf.ms !== undefined && wf.ms > 0) {
      await new Promise((r) => setTimeout(r, Math.min(Number(wf.ms) || 0, Math.max(100, timeoutMs))));
      return { ok: true, timedOut: false, okDesc: `ms ${wf.ms}` };
    }
    const deadline = Date.now() + Math.max(100, Math.min(Number(timeoutMs) || 15000, 60000));
    const urlMatch = (target, pattern) => {
      if (!pattern)
        return true;
      const m = pattern.match(/^\/(.*)\/([a-z]*)$/);
      if (m) {
        try {
          return new RegExp(m[1], m[2].includes("i") ? m[2] : m[2] + "i").test(target);
        } catch {
          return false;
        }
      }
      if (pattern.includes("*")) {
        const esc = pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
        return new RegExp("^" + esc + "$").test(target);
      }
      return target === pattern || target.includes(pattern);
    };
    while (Date.now() < deadline) {
      let ok = true;
      let desc;
      if (wf.selector) {
        ok = await tab.page.evaluate((s2) => {
          try {
            return !!document.querySelector(s2);
          } catch {
            return false;
          }
        }, wf.selector).catch(() => false);
        desc = `selector ${wf.selector}`;
      }
      if (ok && wf.text) {
        ok = await tab.page.evaluate((t) => (document.body?.innerText ?? "").includes(t), wf.text).catch(() => false);
        desc = `text ${JSON.stringify(wf.text)}`;
      }
      if (ok && wf.url) {
        ok = urlMatch(tab.page.url(), String(wf.url));
        desc = `url ${wf.url}`;
      }
      if (ok && wf.js) {
        ok = await tab.page.evaluate((c) => {
          try {
            return !!eval(c);
          } catch {
            return false;
          }
        }, wf.js).catch(() => false);
        desc = `js ${wf.js.slice(0, 40)}`;
      }
      if (ok)
        return { ok: true, timedOut: false, okDesc: desc };
      await new Promise((r) => setTimeout(r, 120));
    }
    return { ok: false, timedOut: true };
  }
  askConfirm(s2, stepIndex, step, hit, requestId) {
    return new Promise((resolve) => {
      const pending = {
        requestId,
        stepIndex,
        step,
        summary: hit.summary,
        rule: hit.rule,
        createdAt: Date.now(),
        resolve: (approved) => {
          clearTimeout(timeout);
          s2.pendingConfirms.delete(requestId);
          resolve(approved);
        }
      };
      s2.pendingConfirms.set(requestId, pending);
      const timeoutMs2 = Math.max(1000, Number(s2.policy.confirmTimeoutMs ?? 60000));
      const timeout = setTimeout(() => {
        if (s2.pendingConfirms.delete(requestId))
          resolve(false);
      }, timeoutMs2);
    });
  }
  async requestConfirm(s2, hit, stepIndex = 0, step = { type: "eval" }) {
    if (s2.paused)
      throw new BrowserError(ErrorCodes.PAUSED, "浏览器已暂停；用户需要先恢复（/browser resume 或面板里的恢复按钮）");
    if (!s2.policy.confirmSensitive)
      return { approved: true };
    const remembered = s2.policy.rememberedRules?.[hit.rule];
    if (remembered === "allow")
      return { approved: true, auto: "allow" };
    if (remembered === "deny")
      return { approved: false, auto: "deny", confirm: { requestId: "", stepIndex, type: hit.type, summary: hit.summary, rule: hit.rule, remembered: "deny" } };
    const requestId = randomBytes(6).toString("hex");
    const confirm = { requestId, stepIndex, type: hit.type, summary: hit.summary, rule: hit.rule };
    this.pushEvent?.({ event: "session.confirm", params: { sessionId: s2.sessionId, requestId, summary: hit.summary, rule: hit.rule } });
    const approved = await this.askConfirm(s2, stepIndex, step, hit, requestId);
    return { approved, confirm };
  }
  confirm(sessionId2, requestId, approve, remember) {
    const s2 = this.sessions.get(sessionId2);
    const p = s2?.pendingConfirms.get(requestId);
    if (!p)
      return { ok: false, found: false };
    if (remember === "allow" || remember === "deny") {
      s2.policy.rememberedRules[p.rule] = remember;
    }
    p.resolve(approve);
    return { ok: true, found: true, ...remember ? { remembered: `${p.rule}=${remember}` } : {} };
  }
  setRememberedRule(sessionId2, rule, decision) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return {};
    if (decision === null)
      delete s2.policy.rememberedRules[rule];
    else
      s2.policy.rememberedRules[rule] = decision;
    return { ...s2.policy.rememberedRules };
  }
  async captureDiffBase(tab2) {
    let url = "";
    let title = "";
    try {
      url = tab2.page.url();
      title = tab2.lastTitle ?? await tab2.page.title();
    } catch {}
    const { elements } = await collectPageModel({ page: tab2.page, cdp: tab2.cdp, tab: tab2.id, sid: "", detail: "full" }, { stamp: false });
    const textKeys = new Set;
    for (const e of elements)
      if (e.isText && e.text) {
        const k = normSpace(e.text);
        if (k)
          textKeys.add(k);
      }
    let bodyText = "";
    try {
      bodyText = normSpace(await tab2.page.evaluate(() => document.body?.innerText ?? ""));
    } catch {}
    return { url, title, elements, textKeys, bodyText };
  }
  async computeDiff(tab2, base, _s) {
    const diff = {};
    let url = "";
    let title = "";
    try {
      url = tab2.page.url();
      title = await tab2.page.title();
      tab2.page._lastTitle = title;
    } catch {}
    if (url && url !== base.url)
      diff.url = url;
    if (title && title !== base.title)
      diff.title = title;
    const { elements } = await collectPageModel({ page: tab2.page, cdp: tab2.cdp, tab: tab2.id, sid: "", detail: "full" }, { stamp: false });
    const baseKeys = new Set(base.elements.map((e) => `${e.role}|${e.name}`));
    const nowKeys = new Set(elements.map((e) => `${e.role}|${e.name}`));
    const isInteractiveKey = (k) => !["paragraph", "heading1", "heading2", "heading3", "heading4", "heading5", "heading6", "listitem", "generic"].includes(k.split("|")[0]);
    const appeared = [...nowKeys].filter((k) => !baseKeys.has(k) && !baseKeys.has(k.replace(/,/g, ""))).slice(0, 8);
    const disappeared = [...baseKeys].filter((k) => !nowKeys.has(k)).slice(0, 8);
    if (appeared.length)
      diff.appeared = appeared;
    if (disappeared.length)
      diff.disappeared = disappeared;
    const newTexts = [];
    for (const e of elements) {
      if (e.isText && e.text) {
        const k = normSpace(e.text);
        if (k && !base.textKeys.has(k))
          newTexts.push(k.slice(0, 160));
      }
    }
    try {
      const nowText = normSpace(await tab2.page.evaluate(() => document.body?.innerText ?? ""));
      const cnt = (str, sub) => str.split(sub).length - 1;
      if (nowText !== base.bodyText) {
        const before = base.bodyText.split(/(?<=[。！？.!?;；]) |\n/).map((x) => x.trim()).filter(Boolean);
        const now = nowText.split(/(?<=[。！？.!?;；]) |\n/).map((x) => x.trim()).filter(Boolean);
        const counts = new Map;
        for (const l of before)
          counts.set(l, (counts.get(l) ?? 0) + 1);
        for (const l of now) {
          const c2 = counts.get(l) ?? 0;
          if (c2 > 0)
            counts.set(l, c2 - 1);
          else if (l.length <= 200 && !newTexts.some((t) => t.includes(l) || l.includes(t)))
            newTexts.push(l.slice(0, 160));
        }
      }
    } catch {}
    if (newTexts.length)
      diff.addedText = newTexts.slice(0, 6);
    if (tab2.pendingDialog) {
      diff.dialog = tab2.pendingDialog;
      tab2.pendingDialog = undefined;
    }
    if (tab2.pendingDownload) {
      diff.download = tab2.pendingDownload;
      tab2.pendingDownload = undefined;
    }
    return diff;
  }
  async tabs(sessionId2, op, arg) {
    const s2 = await this.ensure(sessionId2);
    if (op === "new")
      await this.newTab(s2, arg?.url);
    else if (op === "close") {
      const t = this.tab(s2, arg?.tab);
      s2.tabs = s2.tabs.filter((x) => x !== t);
      if (s2.activeTab === t) {
        s2.activeTab = s2.tabs[s2.tabs.length - 1];
        if (s2.activeTab) {
          try {
            await s2.activeTab.page.bringToFront();
          } catch {}
        }
      }
      t.closedAt = Date.now();
      (s2.closedTabs ??= new Map).set(t.id, { url: t.lastUrl ?? "", closedAt: t.closedAt });
      const ct = s2.closedTabs;
      while (ct.size > 32) {
        const first = ct.keys().next().value;
        if (first !== undefined)
          ct.delete(first);
      }
      s2.lastTabClosedAt = t.closedAt;
      try {
        t.screencastCtl.release();
      } catch {}
      t.screencast.frame = undefined;
      t.screencast.refCount = 0;
      t.screencast.active = false;
      try {
        await t.page.close();
      } catch {}
      if (s2.tabs.length === 0)
        this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused: s2.paused, tabs: 0 } });
    } else if (op === "switch") {
      const t = this.tab(s2, arg?.tab);
      s2.activeTab = t;
      try {
        await t.page.bringToFront();
      } catch {}
    }
    return this.info(s2).tabs;
  }
  async setPaused(sessionId2, paused, note) {
    const s2 = await this.ensure(sessionId2);
    s2.paused = paused;
    if (note)
      s2.resumeNote = { note: String(note), elapsedMs: s2.handoff ? Date.now() - s2.handoff.createdAt : 0, ts: Date.now() };
    if (!paused)
      this.settleHandoff(s2, { resumed: true, note: note ? String(note) : undefined });
    this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused, ...note ? { note: String(note) } : {} } });
  }
  async stateLine(sessionId2) {
    const s2 = this.sessions.get(sessionId2);
    if (!s2)
      return;
    const tab2 = s2.activeTab;
    let url;
    let title;
    try {
      url = tab2?.page.url();
      title = tab2 ? await tab2.page.title() : undefined;
    } catch {}
    return [
      url,
      title ? JSON.stringify(title) : "",
      `标签 ${s2.tabs.length}`,
      s2.paused ? "已暂停" : "",
      s2.handoff ? `等待用户接管：${s2.handoff.reason}` : "",
      s2.resumeNote ? `用户已接管并恢复（${s2.resumeNote.elapsedMs}ms${s2.resumeNote.note ? `，备注：${s2.resumeNote.note}` : ""}）` : ""
    ].filter(Boolean).join(" · ");
  }
  async closeAll() {
    for (const id of [...this.sessions.keys()])
      await this.close(id);
  }
}
function assertHttpUrl2(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new BrowserError(ErrorCodes.BAD_PARAMS, `不是合法的 URL：${url}`);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `只允许 http/https，拒绝 ${u.protocol}`);
  }
}
function normSpace(s2) {
  return s2.split(/\s+/).join(" ").trim();
}
installSessionExt(SessionManager);

// packages/daemon/src/main.ts
init_trace();
var TRACED_METHODS = new Set([
  "page.open",
  "page.act",
  "page.read",
  "page.shot",
  "page.wait",
  "page.eval",
  "page.net",
  "page.find",
  "session.snapshot",
  "session.pause",
  "session.resume",
  "session.close",
  "tabs.new",
  "tabs.close",
  "tabs.switch",
  "page.input",
  "page.nav",
  "page.handoff",
  "page.downloads",
  "page.inspect",
  "session.save",
  "session.restore",
  "session.forget",
  "page.console",
  "page.pdf",
  "page.storage",
  "page.assert",
  "page.env",
  "page.ax",
  "page.forms",
  "page.extract",
  "page.highlight"
]);
function summarize(result) {
  if (result === null || result === undefined)
    return "";
  if (typeof result === "string")
    return result.slice(0, 200);
  if (typeof result !== "object")
    return String(result);
  const bits = [];
  if (result.sid)
    bits.push(`sid=${result.sid}`);
  if (result.tab)
    bits.push(`tab=${result.tab}`);
  if (result.ok !== undefined)
    bits.push(`ok=${result.ok}`);
  if (result.url)
    bits.push(`url=${String(result.url).slice(0, 100)}`);
  if (result.bytes !== undefined)
    bits.push(`bytes=${result.bytes}`);
  if (result.text && typeof result.text === "string")
    bits.push(`text=${result.text.length}字符`);
  if (result.path)
    bits.push(`path=${String(result.path).slice(0, 120)}`);
  if (result.steps)
    bits.push(`steps=${result.steps.length}`);
  if (result.diff && typeof result.diff === "object") {
    const d = result.diff;
    const db = [];
    if (d.url)
      db.push("url");
    if (d.title)
      db.push("title");
    if (d.appeared?.length)
      db.push("appeared=" + d.appeared.length);
    if (d.disappeared?.length)
      db.push("disappeared=" + d.disappeared.length);
    if (d.addedText?.length)
      db.push("addedText=" + d.addedText.length);
    if (d.dialog)
      db.push("dialog");
    if (d.download)
      db.push("download");
    if (db.length)
      bits.push("diff=" + db.join(","));
  }
  return bits.join(" ").slice(0, 300);
}
var VERSION = "0.4.0";
function idleTimeoutMs() {
  const n = Number(process.env.AIB_IDLE_MS ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
var clients = new Set;
var lastActivityAt = Date.now();
var inflight = 0;
function touchActivity() {
  lastActivityAt = Date.now();
}
function log(...args) {
  process.stderr.write(`[daemon] ${args.map((a) => typeof a === "string" ? a : JSON.stringify(a)).join(" ")}
`);
}
function daemonFile() {
  return join8(paths().data, "daemon.json");
}
function readDaemonInfo() {
  try {
    const f = daemonFile();
    if (!existsSync5(f))
      return;
    return JSON.parse(readFileSync4(f, "utf8"));
  } catch {
    return;
  }
}
async function pingDaemon(info) {
  try {
    const res = await fetch(`http://127.0.0.1:${info.port}/health`, { signal: AbortSignal.timeout(800) });
    if (!res.ok)
      return false;
    const j = await res.json();
    return j.pid === info.pid && j.version === info.version;
  } catch {
    return false;
  }
}
async function main() {
  const p = paths();
  ensureDir(p.data);
  ensureDir(p.shots);
  ensureDir(p.downloads);
  ensureDir(p.traces);
  const existing = readDaemonInfo();
  if (existing && await pingDaemon(existing)) {
    log(`daemon already running pid=${existing.pid} port=${existing.port}`);
    process.stdout.write(JSON.stringify({ ok: true, alreadyRunning: true, ...existing }) + `
`);
    return;
  }
  let kernel;
  let resolution;
  try {
    resolution = resolveKernel();
    kernel = new Kernel({ headless: process.env.AIB_HEADLESS !== "0" });
    await kernel.ensure();
  } catch (e) {
    writeFileSync3(join8(p.data, "daemon.error.json"), JSON.stringify({ code: e?.code ?? "INTERNAL", message: String(e?.message ?? e) }, null, 2));
    log("failed to start kernel:", e?.message ?? e);
    process.exit(2);
  }
  const token = randomBytes2(24).toString("hex");
  const events = (ev) => {
    const data = JSON.stringify(ev);
    for (const c2 of clients) {
      try {
        c2.send(data);
      } catch {}
    }
  };
  const manager = new SessionManager(kernel, events);
  const httpServer = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, version: VERSION, pid: process.pid, kernel: kernel.info, idleMs: idleTimeoutMs(), lastActivityAt }));
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });
  const wss = new import_websocket_server.default({ noServer: true });
  httpServer.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }
    const auth = req.headers["authorization"] ?? url.searchParams.get("token");
    if (auth !== `Bearer ${token}` && auth !== token) {
      socket.write(`HTTP/1.1 401 Unauthorized\r
\r
`);
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });
  wss.on("connection", (ws) => {
    touchActivity();
    const client = { send: (data) => {
      try {
        ws.send(data);
      } catch {}
    } };
    clients.add(client);
    ws.on("close", () => clients.delete(client));
    ws.on("error", () => clients.delete(client));
    ws.on("message", async (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        try {
          ws.send(JSON.stringify({ id: null, error: { code: ErrorCodes.BAD_PARAMS, message: "invalid JSON" } }));
        } catch {}
        return;
      }
      const reply = (body) => {
        try {
          ws.send(JSON.stringify(body));
        } catch {}
      };
      if (!msg || typeof msg.method !== "string") {
        reply({ id: msg?.id ?? null, error: { code: ErrorCodes.BAD_PARAMS, message: "missing method" } });
        return;
      }
      const t02 = Date.now();
      touchActivity();
      inflight++;
      const sessionId2 = String(msg.params?.sessionId ?? "default");
      try {
        const result = await dispatch(msg, manager, kernel);
        reply({ id: msg.id ?? null, result });
        if (TRACED_METHODS.has(msg.method)) {
          appendTrace({ ts: t02, sessionId: sessionId2, method: msg.method, params: msg.params, ok: true, durationMs: Date.now() - t02, resultSummary: summarize(result) });
        }
      } catch (e) {
        const err = e instanceof BrowserError ? e.toJSON() : { code: ErrorCodes.INTERNAL, message: String(e?.message ?? e) };
        reply({ id: msg.id ?? null, error: err });
        if (TRACED_METHODS.has(msg.method)) {
          appendTrace({ ts: t02, sessionId: sessionId2, method: msg.method, params: msg.params, ok: false, code: err.code, message: err.message, durationMs: Date.now() - t02 });
        }
      } finally {
        inflight--;
        touchActivity();
      }
    });
  });
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const port = httpServer.address().port;
  const info = { pid: process.pid, port, token, version: VERSION, startedAt: Date.now() };
  writeFileSync3(daemonFile(), JSON.stringify(info, null, 2));
  writeKernelInfo(kernel.info);
  log(`ready pid=${process.pid} port=${port} kernel=${resolution.flavor} ${kernel.info?.version}`);
  process.stdout.write(JSON.stringify({ ok: true, pid: process.pid, port, version: VERSION, kernel: kernel.info, protocol: PROTOCOL_VERSION }) + `
`);
  let shuttingDown = false;
  const shutdown = async (code2 = 0) => {
    if (shuttingDown)
      return;
    shuttingDown = true;
    log("shutting down");
    try {
      await manager.closeAll();
      await kernel.close();
    } catch {}
    try {
      wss.close();
    } catch {}
    try {
      httpServer.close();
    } catch {}
    try {
      const f = daemonFile();
      if (existsSync5(f)) {
        const cur = JSON.parse(readFileSync4(f, "utf8"));
        if (cur.pid === process.pid)
          unlinkSync2(f);
      }
    } catch {}
    process.exit(code2);
  };
  const idleMs = idleTimeoutMs();
  if (idleMs > 0) {
    const every = Math.max(500, Math.min(15000, Math.floor(idleMs / 4)));
    const idleTimer = setInterval(() => {
      if (shuttingDown || inflight > 0)
        return;
      const idleFor = Date.now() - lastActivityAt;
      if (idleFor >= idleMs) {
        log(`idle for ${Math.round(idleFor / 1000)}s ≥ ${Math.round(idleMs / 1000)}s → shutting down (AIB_IDLE_MS)`);
        shutdown(0);
      }
    }, every);
    idleTimer.unref?.();
  }
  process.on("SIGINT", () => void shutdown(0));
  process.on("SIGTERM", () => void shutdown(0));
  if (process.stdin && !process.stdin.isTTY && process.env.AIB_STDIN_SHUTDOWN === "1") {
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (d) => {
      if (String(d).includes("shutdown"))
        shutdown(0);
    });
    process.stdin.resume();
  }
}
async function dispatch(msg, manager, kernel) {
  const p = msg.params ?? {};
  switch (msg.method) {
    case "daemon.info":
      return { version: VERSION, protocol: PROTOCOL_VERSION, pid: process.pid, kernel: kernel.info, kernelAlive: kernel.isAlive(), kernelRestarts: manager.kernelRestarts, sessions: manager.list().length, idleMs: idleTimeoutMs(), lastActivityAt };
    case "daemon.shutdown":
      setTimeout(() => process.exit(0), 50);
      return { ok: true };
    case "session.ensure":
      return manager.info(await manager.ensure(p.sessionId));
    case "session.status": {
      const s2 = manager.get(p.sessionId);
      return s2 ? manager.info(s2) : null;
    }
    case "session.close":
      return { closed: await manager.close(p.sessionId) };
    case "session.pause":
      await manager.setPaused(p.sessionId, true);
      return { paused: true };
    case "session.resume": {
      const note = p.note !== undefined ? String(p.note) : undefined;
      await manager.setPaused(p.sessionId, false, note);
      return { paused: false, ...note ? { note } : {} };
    }
    case "session.stateLine":
      return { line: await manager.stateLine(p.sessionId) };
    case "session.snapshot": {
      if (p.ax) {
        const ax = await manager.axTree(p.sessionId, { tab: p.tab, maxLines: p.maxLines, budget: p.budget });
        return { sid: "", tab: p.tab ?? "", url: "", title: "", status: "ax", text: ax.text, truncated: ax.truncated, elementCount: ax.lines, bytes: Buffer.byteLength(ax.text, "utf8"), ax: true };
      }
      const snap = await manager.snapshot(p.sessionId, p);
      return {
        sid: snap.sid,
        tab: snap.tab,
        url: snap.url,
        title: snap.title,
        status: snap.status,
        text: snap.text,
        truncated: snap.truncated,
        cursor: snap.cursor,
        elementCount: snap.elementCount,
        bytes: snap.bytes,
        folded: snap.folded,
        ...snap.delta ? { delta: snap.delta } : {}
      };
    }
    case "page.open":
      return manager.open({ sessionId: p.sessionId, url: p.url, newTab: p.newTab, waitUntil: p.waitUntil ?? "load", timeoutMs: p.timeoutMs });
    case "page.act": {
      const r = await manager.act(p.sessionId, { tab: p.tab, steps: p.steps ?? [], observe: p.observe, settle: p.settle, detail: p.detail, timeoutMs: p.timeoutMs, approved: p.approved });
      return {
        ok: r.ok,
        steps: r.steps,
        status: r.status ?? "ok",
        confirm: r.confirm,
        diff: r.diff,
        sid: r.snapshot?.sid,
        pageStatus: r.snapshot?.status,
        text: r.snapshot?.text,
        truncated: r.snapshot?.truncated,
        bytes: r.snapshot?.bytes,
        elementCount: r.snapshot?.elementCount,
        cursor: r.snapshot?.cursor,
        folded: r.snapshot?.folded
      };
    }
    case "confirm.respond": {
      const remember = p.remember === "allow" || p.remember === "deny" ? p.remember : undefined;
      return manager.confirm(p.sessionId, String(p.requestId ?? ""), !!p.approve, remember);
    }
    case "policy.remember": {
      return { rememberedRules: manager.setRememberedRule(p.sessionId, String(p.rule ?? ""), p.decision === "allow" || p.decision === "deny" ? p.decision : null) };
    }
    case "policy.get": {
      const s2 = manager.get(p.sessionId);
      return s2 ? { policy: s2.policy, pendingConfirms: [...s2.pendingConfirms.values()].map((c2) => ({ requestId: c2.requestId, summary: c2.summary, rule: c2.rule, stepIndex: c2.stepIndex, createdAt: c2.createdAt })) } : { policy: null, pendingConfirms: [] };
    }
    case "policy.set": {
      const s2 = await manager.ensure(p.sessionId);
      const pol = p.policy ?? {};
      if (Array.isArray(pol.allowDomains))
        s2.policy.allowDomains = pol.allowDomains.map(String);
      if (Array.isArray(pol.denyDomains))
        s2.policy.denyDomains = pol.denyDomains.map(String);
      if (typeof pol.confirmSensitive === "boolean")
        s2.policy.confirmSensitive = pol.confirmSensitive;
      if (Array.isArray(pol.extraSensitiveText))
        s2.policy.extraSensitiveText = pol.extraSensitiveText.map(String);
      if (typeof pol.confirmTimeoutMs === "number" && pol.confirmTimeoutMs > 0)
        s2.policy.confirmTimeoutMs = Math.floor(pol.confirmTimeoutMs);
      if (pol.rememberedRules && typeof pol.rememberedRules === "object") {
        const r = {};
        for (const [k, v] of Object.entries(pol.rememberedRules))
          if (v === "allow" || v === "deny")
            r[String(k)] = v;
        s2.policy.rememberedRules = r;
      }
      return { policy: s2.policy };
    }
    case "page.read": {
      const r = await manager.read(p.sessionId, { mode: p.mode, ref: p.ref, tab: p.tab, budget: p.budget });
      return r;
    }
    case "page.find": {
      const r = await manager.find(p.sessionId, { query: String(p.query ?? ""), limit: p.limit, tab: p.tab });
      return { query: r.query, matches: r.matches, sid: r.sid };
    }
    case "page.shot": {
      return await manager.shot(p.sessionId, { ref: p.ref, fullPage: p.fullPage, annotate: p.annotate, clip: p.clip, grid: p.grid, zoom: p.zoom, quality: p.quality, tab: p.tab });
    }
    case "page.inspect": {
      return await manager.inspect(p.sessionId, { ref: p.ref, selector: p.selector, tab: p.tab });
    }
    case "page.assert": {
      return await manager.assert(p.sessionId, { ref: p.ref, selector: p.selector, target: p.target, url: p.url, text: p.text, value: p.value, visible: p.visible, checked: p.checked, count: p.count, no_console_errors: p.no_console_errors, no_failed_requests: p.no_failed_requests, include_report: p.include_report, tab: p.tab });
    }
    case "page.forms": {
      return await manager.forms(p.sessionId, { op: p.op, values: p.values, form: p.form, tab: p.tab });
    }
    case "page.extract": {
      return await manager.extract(p.sessionId, { op: p.op, index: p.index, fields: p.fields, within: p.within, save: p.save, format: p.format, tab: p.tab });
    }
    case "page.pickAt": {
      return await manager.pickAt(p.sessionId, { x: p.x, y: p.y, tab: p.tab });
    }
    case "page.env": {
      return await manager.env(p.sessionId, { viewport: p.viewport, user_agent: p.user_agent, locale: p.locale, timezone: p.timezone, color_scheme: p.color_scheme, offline: p.offline, throttle: p.throttle, http_auth: p.http_auth, clear_http_auth: p.clear_http_auth, tab: p.tab });
    }
    case "page.wait": {
      return await manager.wait(p.sessionId, { for: p.for, text: p.text, ref: p.ref, selector: p.selector, url: p.url, js: p.js, status: p.status, minStatus: p.minStatus, timeoutMs: p.timeoutMs, tab: p.tab });
    }
    case "page.eval": {
      const code2 = String(p.code ?? "");
      if (code2.length > 20000)
        throw new BrowserError(ErrorCodes.BAD_PARAMS, "eval 代码过长");
      return await manager.evalPage(p.sessionId, { code: code2, ref: p.ref, tab: p.tab, approved: !!p.approved });
    }
    case "page.net": {
      return await manager.net(p.sessionId, { op: p.op, pattern: p.pattern, tab: p.tab, limit: p.limit, id: p.id, with_body: p.with_body, status: p.status, headers: p.headers, body: p.body, delay_ms: p.delay_ms, url: p.url });
    }
    case "page.media": {
      return await manager.media(p.sessionId, { kinds: p.kinds, tab: p.tab, limit: p.limit, in_page: p.in_page, net: p.net });
    }
    case "page.download_via": {
      return await manager.downloadVia(p.sessionId, { url: p.url, path: p.path, tab: p.tab, filename: p.filename });
    }
    case "page.events": {
      return await manager.events(p.sessionId, { since: p.since, limit: p.limit, tab: p.tab, kinds: p.kinds });
    }
    case "session.trace": {
      await Promise.resolve().then(() => init_trace());
      const info = traceInfo(p.sessionId);
      return p.tail ? { ...info, tail: readTraceTail(p.sessionId, p.tail) } : info;
    }
    case "screencast.start": {
      const t = await manager.screencastStart(p.sessionId, p.tab);
      return { ok: true, active: t.screencast.active, refCount: t.screencast.refCount, seq: t.screencast.seq, lastError: t.screencast.lastError };
    }
    case "screencast.stop": {
      const t = await manager.screencastStop(p.sessionId, p.tab);
      return { ok: true, active: t.screencast.active, refCount: t.screencast.refCount };
    }
    case "screencast.frame": {
      const t = manager.screencastFrame(p.sessionId, p.tab);
      return t;
    }
    case "session.timeline": {
      return manager.timeline(p.sessionId, Number(p.since ?? 0), Number(p.limit ?? 50));
    }
    case "panel.state": {
      return manager.panelState(p.sessionId);
    }
    case "page.input": {
      return await manager.input(p.sessionId, { tab: p.tab, events: p.events });
    }
    case "page.nav": {
      return await manager.nav(p.sessionId, { tab: p.tab, op: p.op, url: p.url });
    }
    case "page.handoff": {
      return await manager.handoff(p.sessionId, { reason: p.reason, note: p.note, timeoutMs: p.timeoutMs });
    }
    case "page.ask": {
      return await manager.ask(p.sessionId, { question: p.question, options: p.options, multi: p.multi, allow_text: p.allow_text, timeoutMs: p.timeoutMs });
    }
    case "page.answer": {
      return manager.answer(p.sessionId, { requestId: p.requestId, choice: p.choice, choices: p.choices, text: p.text });
    }
    case "page.highlight": {
      return await manager.highlight(p.sessionId, { ref: p.ref, target: p.target, selector: p.selector, refs: p.refs, label: p.label, scroll: p.scroll, ttlMs: p.ttlMs, tab: p.tab });
    }
    case "session.save": {
      return await manager.saveSession(p.sessionId);
    }
    case "session.restore": {
      return await manager.restoreSession(p.sessionId);
    }
    case "session.forget": {
      return manager.forgetSession(p.sessionId);
    }
    case "session.consumeResumeNote": {
      return { note: manager.consumeResumeNote(p.sessionId) };
    }
    case "page.dom": {
      return await manager.dom(p.sessionId, { op: p.op, ref: p.ref, selector: p.selector, depth: p.depth, tab: p.tab });
    }
    case "page.storage": {
      return await manager.storage(p.sessionId, { op: p.op, kind: p.kind, key: p.key, value: p.value, domain: p.domain, url: p.url, tab: p.tab, approved: !!p.approved });
    }
    case "page.perf": {
      return await manager.perf(p.sessionId, { op: p.op, tab: p.tab, top: p.top });
    }
    case "page.console": {
      return manager.consoleLog(p.sessionId, { since: p.since, level: p.level, limit: p.limit, clear: p.clear, tab: p.tab });
    }
    case "page.pdf": {
      return await manager.pdf(p.sessionId, { format: p.format, landscape: p.landscape, printBackground: p.printBackground, scale: p.scale, tab: p.tab, path: p.path });
    }
    case "page.downloads": {
      return manager.downloads(p.sessionId, Number(p.limit ?? 30));
    }
    case "sessions.list": {
      return manager.sessionsList();
    }
    case "tabs.list":
      return manager.tabs(p.sessionId, "list");
    case "tabs.new":
      return manager.tabs(p.sessionId, "new", { url: p.url });
    case "tabs.close":
      return manager.tabs(p.sessionId, "close", { tab: p.tab });
    case "tabs.switch":
      return manager.tabs(p.sessionId, "switch", { tab: p.tab });
    default:
      throw new BrowserError(ErrorCodes.BAD_PARAMS, `unknown method: ${msg.method}`);
  }
}
main().catch((e) => {
  log("fatal:", e?.message ?? e);
  process.exit(1);
});
