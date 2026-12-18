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
      const location = res.headers.location;
      const statusCode = res.statusCode;
      if (location && opts2.followRedirects && statusCode >= 300 && statusCode < 400) {
        if (++websocket._redirects > opts2.maxRedirects) {
          abortHandshake(websocket, req, "Maximum redirects exceeded");
          return;
        }
        req.abort();
        let addr;
        try {
          addr = new URL2(location, address);
        } catch (e) {
          const err = new SyntaxError(`Invalid URL: ${location}`);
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
    NOT_FOUND: "NOT_FOUND",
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
    sessions: join(data, "sessions")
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
var INJECT_FN, FIND_BY_INDEX_FN, CLEANUP_FN;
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
  const full = restLines.join(`
`);
  const { text, truncated, bytes } = truncateAtBoundary(full, opts2.budget);
  let cursor;
  if (truncated) {
    const kept = text.split(`
`).length;
    cursor = Buffer.from(String(startLine + kept), "utf8").toString("base64");
  }
  return { refs, byKey, list, text, truncated, bytes, cursor, startLine, totalLines: lines.length, elementCount: visible.length, folded };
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
async function takeSnapshotWithElements(ctx) {
  const detail = ctx.detail ?? "outline";
  const sid = nextSid();
  const gen = ctx.cursor ? ctx.previous?.gen ?? nextGen() : nextGen();
  const { elements, frames, isolatedWorlds } = await collectPageModel({ ...ctx, sid, detail }, { gen });
  const built = buildModel(elements, { detail, within: ctx.within, budget: ctx.budget ?? DEFAULT_BUDGET, previous: ctx.previous, cursor: ctx.cursor });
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
    status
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
async function scrollIntoViewAndRect(tab2, entry, worldId) {
  const objectId = await getObjectId(tab2, entry, worldId);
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
async function performStep(ctx) {
  const { tab: tab2, step } = ctx;
  switch (step.type) {
    case "click": {
      const res = await resolveRef(tab2, step.ref);
      if (res.oopif) {
        const dis = await res.oopif.handle.evaluate((el) => !!el.disabled).catch(() => false);
        if (dis)
          throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态，无法点击`);
        await oopifClickAct(res.oopif, { button: step.button ?? "left" });
        return { rebound: res.rebound };
      }
      const { entry, rebound, worldId } = res;
      const r = await scrollIntoViewAndRect(tab2, entry, worldId);
      if (r.disabled)
        throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态，无法点击`);
      const oid = await getObjectId(tab2, entry, worldId);
      let hit = await hitTest(tab2, r.x, r.y, oid);
      if (!hit.ok) {
        await tab2.cdp.send("Runtime.callFunctionOn", { objectId: oid, functionDeclaration: 'function(){ this.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }) }' }).catch(() => {});
        await sleep(80);
        const r2 = await scrollIntoViewAndRect(tab2, entry, worldId);
        hit = await hitTest(tab2, r2.x, r2.y, oid);
        if (hit.ok) {
          await clickAt(tab2, r2.x, r2.y, step.button ?? "left");
          return { rebound, retried: true };
        }
      }
      if (!hit.ok) {
        throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 被遮挡：点击位置上方是 ${hit.top || "其他元素"}。可用 browser_snapshot(within) 查看遮挡层，或先关闭遮罩/弹层`, { obscured: true, ref: step.ref, top: hit.top });
      }
      await clickAt(tab2, r.x, r.y, step.button ?? "left");
      return { rebound };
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
      const res = await resolveRef(tab2, step.ref);
      if (res.oopif) {
        await oopifClickAct(res.oopif, { clickCount: 2 });
        return { rebound: res.rebound };
      }
      const { entry, rebound, worldId } = res;
      const r = await scrollIntoViewAndRect(tab2, entry, worldId);
      if (r.disabled)
        throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态，无法双击`);
      await clickAt(tab2, r.x, r.y, "left", 1);
      await sleep(40);
      await clickAt(tab2, r.x, r.y, "left", 2);
      return { rebound };
    }
    case "rightClick": {
      const res = await resolveRef(tab2, step.ref);
      if (res.oopif) {
        await oopifClickAct(res.oopif, { button: "right" });
        return { rebound: res.rebound };
      }
      const { entry, rebound, worldId } = res;
      const r = await scrollIntoViewAndRect(tab2, entry, worldId);
      await clickAt(tab2, r.x, r.y, "right");
      return { rebound };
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
        const { entry, worldId } = sres;
        await scrollIntoViewAndRect(tab2, entry, worldId);
        return {};
      }
      if (step.text) {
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
        }, step.text).catch(() => false);
        if (!ok2)
          throw new BrowserError(ErrorCodes.NOT_FOUND, `页面上找不到包含 ${JSON.stringify(step.text)} 的可见元素`);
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
      const fres = await resolveRef(tab2, step.ref);
      if (fres.oopif) {
        const h = fres.oopif.handle;
        const dis = await h.evaluate((el) => !!el.disabled).catch(() => false);
        if (dis)
          throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态`);
        await oopifClickAct(fres.oopif);
        const editable = await oopifFocusEditable(fres.oopif);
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
        if (step.text)
          await h.evaluate((el, t) => {
            document.execCommand && document.execCommand("insertText", false, t);
          }, step.text).catch(() => {});
        if (step.type === "type" && step.submit)
          await h.press("Enter").catch(() => {});
        return { rebound: fres.rebound };
      }
      const { entry, rebound, worldId } = fres;
      const r = await scrollIntoViewAndRect(tab2, entry, worldId);
      if (r.disabled)
        throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态`);
      await clickAt(tab2, r.x, r.y);
      await sleep(30);
      const isEditable = await (async () => {
        const objectId = await getObjectId(tab2, entry, worldId);
        const r = await tab2.cdp.send("Runtime.callFunctionOn", {
          objectId,
          functionDeclaration: `function(){ return !!(this.isContentEditable || this.getAttribute && this.getAttribute('contenteditable') !== null); }`,
          returnByValue: true
        });
        return !!r?.result?.value;
      })();
      if (step.type === "fill") {
        if (isEditable) {
          const objectId = await getObjectId(tab2, entry, worldId);
          await tab2.cdp.send("Runtime.callFunctionOn", {
            objectId,
            functionDeclaration: `function(){ this.focus(); const sel = getSelection(); const r = document.createRange(); r.selectNodeContents(this); sel.removeAllRanges(); sel.addRange(r); }`
          }).catch(() => {});
          await pressKey(tab2, "Backspace");
        } else {
          const objectId = await getObjectId(tab2, entry, worldId);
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
      if (step.text)
        await tab2.cdp.send("Input.insertText", { text: step.text });
      if (step.type === "type" && step.submit)
        await pressKey(tab2, "Enter");
      return { rebound };
    }
    case "select": {
      const sres = await resolveRef(tab2, step.ref);
      if (sres.oopif) {
        try {
          await sres.oopif.handle.selectOption(step.value, { timeout: 5000 });
        } catch (e) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的下拉框 ${step.ref} 选择 ${JSON.stringify(step.value)}：${e?.message ?? e}`);
        }
        return { rebound: sres.rebound };
      }
      const { entry, rebound, worldId } = sres;
      const objectId = await getObjectId(tab2, entry, worldId);
      const res = await tab2.cdp.send("Runtime.callFunctionOn", {
        objectId,
        functionDeclaration: `function(val){
          if (this.tagName === 'SELECT') {
            const opts = [...this.options];
            const opt = opts.find(o => o.value === val) || opts.find(o => (o.label || o.textContent || '').trim() === val);
            if (!opt) return { ok: false, options: opts.slice(0, 20).map(o => o.value) };
            this.value = opt.value;
            this.dispatchEvent(new Event('input', { bubbles: true }));
            this.dispatchEvent(new Event('change', { bubbles: true }));
            return { ok: true, value: this.value };
          }
          return { ok: false, reason: 'not a select' };
        }`,
        arguments: [{ value: step.value }],
        returnByValue: true
      });
      const v = res.result?.value;
      if (!v?.ok)
        throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在下拉框 ${step.ref} 选择 ${JSON.stringify(step.value)}；${v?.options ? "可选值 " + JSON.stringify(v.options) : v?.reason ?? ""}`);
      return { rebound };
    }
    case "check":
    case "uncheck": {
      const res = await resolveRef(tab2, step.ref);
      if (res.oopif) {
        const want = step.type === "check";
        const cur = await res.oopif.handle.isChecked().catch(() => null);
        if (cur !== want)
          await res.oopif.handle.click({ timeout: 5000 });
        return { rebound: res.rebound };
      }
      const { entry, rebound, worldId } = res;
      const objectId = await getObjectId(tab2, entry, worldId);
      const want = step.type === "check";
      await tab2.cdp.send("Runtime.callFunctionOn", {
        objectId,
        functionDeclaration: `function(want){ if (this.checked === want) return; this.click(); }`,
        arguments: [{ value: want }],
        returnByValue: true
      });
      return { rebound };
    }
    case "hover": {
      const res = await resolveRef(tab2, step.ref);
      if (res.oopif) {
        try {
          await res.oopif.handle.hover({ timeout: 4000 });
        } catch {}
        return { rebound: res.rebound };
      }
      const { entry, rebound, worldId } = res;
      const r = await scrollIntoViewAndRect(tab2, entry, worldId);
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y, button: "none", buttons: 0 });
      return { rebound };
    }
    case "press": {
      if (step.ref) {
        const res = await resolveRef(tab2, step.ref);
        if (res.oopif) {
          await oopifClickAct(res.oopif);
          await res.oopif.handle.press(step.key, { timeout: 4000 }).catch(() => {});
          return { rebound: res.rebound };
        }
        const { entry, rebound, worldId } = res;
        const r = await scrollIntoViewAndRect(tab2, entry, worldId);
        await clickAt(tab2, r.x, r.y);
        await pressKey(tab2, step.key);
        return { rebound };
      }
      await pressKey(tab2, step.key);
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
        const { entry, worldId } = sres;
        await scrollIntoViewAndRect(tab2, entry, worldId);
        if (!step.dy && !step.dx)
          return {};
      }
      await tab2.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 400, deltaX: step.dx ?? 0, deltaY: step.dy ?? 0 });
      return {};
    }
    case "upload": {
      const ures = await resolveRef(tab2, step.ref);
      if (ures.oopif) {
        try {
          await ures.oopif.handle.setInputFiles(step.paths, { timeout: 5000 });
        } catch (e) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的文件输入框设置文件：${e?.message ?? e}`);
        }
        return { rebound: ures.rebound };
      }
      const { entry, rebound, worldId } = ures;
      const objectId = await getObjectId(tab2, entry, worldId);
      const desc = await tab2.cdp.send("DOM.describeNode", { objectId });
      const backendNodeId = desc?.node?.backendNodeId;
      if (!backendNodeId)
        throw new BrowserError(ErrorCodes.NOT_FOUND, "无法定位文件输入框");
      await tab2.cdp.send("DOM.setFileInputFiles", { files: step.paths, backendNodeId });
      return { rebound };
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
var FIND_DECL, KEY_MAP;
var init_steps = __esm(() => {
  init_src();
  init_inject();
  init_snapshot();
  init_oopif();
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
function createJournal() {
  const entries = [];
  let seq = 0;
  return {
    entries,
    push(kind, text) {
      seq++;
      entries.push({ seq, ts: Date.now(), kind, text });
      if (entries.length > JOURNAL_MAX)
        entries.splice(0, entries.length - JOURNAL_MAX);
      return seq;
    },
    get cursor() {
      return seq;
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
  return { requests: new Map, order: [], blocked: [], lastActivityAt: 0 };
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
    tab2.onNavigate?.();
  });
  cdp.on("Page.navigatedWithinDocument", (e) => {
    const p = e.params ?? e;
    j.push("navigate", `# ${cleanUrl(p.url)}`);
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
    if (p.type !== "error" && p.type !== "warning")
      return;
    const text = (p.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 160);
    j.push("console", `${p.type}: ${text}`);
  });
  cdp.on("Runtime.exceptionThrown", (e) => {
    const p = e.params ?? e;
    const d = p.exceptionDetails ?? {};
    const text = String(d.exception?.description ?? d.text ?? "").split(`
`)[0].slice(0, 160);
    j.push("exception", text);
  });
  cdp.on("DOM.documentUpdated", () => {
    j.push("dom", "DOM updated");
  });
  cdp.on("Fetch.requestPaused", async (e) => {
    const p = e.params ?? e;
    const url = String(p.request?.url ?? "");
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
  try {
    if (net.blocked.length) {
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
    return `${st} ${r.method} ${r.url}${r.resourceType ? ` (${r.resourceType})` : ""}`;
  });
  const failed = net.order.filter((r) => r.failed).length;
  const errs = net.order.filter((r) => (r.status ?? 0) >= 400).length;
  const head = `最近 ${list.length} 条（共 ${net.order.length} 条，失败 ${failed}，HTTP≥400 ${errs}，拦截规则 ${net.blocked.length}）`;
  return head + `
` + lines.join(`
`);
}
var JOURNAL_MAX = 500, NET_MAX = 300, netSeq = 0;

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

// packages/daemon/src/trace.ts
import { appendFileSync, existsSync as existsSync4, mkdirSync as mkdirSync3, readFileSync as readFileSync3, statSync as statSync3 } from "node:fs";
import { join as join4 } from "node:path";
function tracePath(sessionId2) {
  const dir = join4(paths().data, "traces");
  if (!existsSync4(dir))
    mkdirSync3(dir, { recursive: true });
  const safe = sessionId2.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 80) || "default";
  return join4(dir, `${safe}.jsonl`);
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
    else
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
      bytes = statSync3(p).size;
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
import { existsSync as existsSync5, readFileSync as readFileSync4, unlinkSync, writeFileSync as writeFileSync2 } from "node:fs";
import { randomBytes as randomBytes2 } from "node:crypto";
import { join as join7 } from "node:path";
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
    const { chromium } = playwright();
    const server = await chromium.launchServer({
      executablePath: this.resolution.executablePath,
      headless,
      args: this.buildArgs(),
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false
    });
    this.server = server;
    const browser = await chromium.connect(server.wsEndpoint());
    this.browser = browser;
    this.generation++;
    const myGen = this.generation;
    browser.on("disconnected", () => {
      if (this.generation !== myGen)
        return;
      this.browser = undefined;
      this.server = undefined;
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
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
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
import { join as join6 } from "node:path";
import { randomBytes } from "node:crypto";

// packages/daemon/src/session-ext.ts
init_src();
init_paths();
init_snapshot();
init_inject();
import { join as join5 } from "node:path";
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
    const out = join5(dir, `shot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${jpegish ? "jpg" : "png"}`);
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
      const m = pattern.match(/^\/(.*)\/([a-z]*)$/);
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
    s2.toolCalls++;
    await Promise.resolve();
    return { text: formatNet(tab2.net, opts2.limit ?? 30) };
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
    const pendingConfirms = [...s2.pendingConfirms.values()].map((c2) => ({ requestId: c2.requestId, summary: c2.summary, rule: c2.rule, stepIndex: c2.stepIndex, createdAt: c2.createdAt }));
    let status = "idle";
    if (s2.paused)
      status = s2.handoff ? "handoff" : "paused";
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
      pendingConfirms,
      policy: s2.policy,
      timeline,
      lastClosedAt: s2.lastClosedAt,
      kernelRestarts: this.kernelRestarts ?? 0,
      lastKernelDrop: this.lastKernelDrop ?? null,
      restorable: !!this.hasSavedSession(sessionId2)
    };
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
        await tab2.cdp.send("Input.dispatchKeyEvent", {
          type: down ? "keyDown" : "keyUp",
          key: keyCode,
          code: code2,
          windowsVirtualKeyCode: vk,
          nativeVirtualKeyCode: vk,
          text: down && ev.text ? String(ev.text) : undefined,
          unmodifiedText: down && ev.text ? String(ev.text) : undefined,
          modifiers: mask(ev.modifiers),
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
  proto.handoff = async function(sessionId2, opts2) {
    const s2 = await this.ensure(sessionId2);
    const reason = String(opts2.reason ?? "需要你接管浏览器").slice(0, 300);
    const note = String(opts2.note ?? "").slice(0, 1000);
    if (s2.handoff)
      this.settleHandoff(s2, { resumed: false, timedOut: true });
    const requestId = Math.random().toString(36).slice(2, 10);
    const timeoutMs = Math.max(500, Math.min(Number(opts2.timeoutMs ?? 300000) || 300000, 3600000));
    s2.paused = true;
    this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused: true } });
    const result = await new Promise((resolve) => {
      const h = {
        requestId,
        reason,
        note,
        createdAt: Date.now(),
        deadlineAt: Date.now() + timeoutMs,
        resolve
      };
      h.timer = setTimeout(() => {
        this.settleHandoff(s2, { resumed: false, timedOut: true });
      }, timeoutMs);
      s2.handoff = h;
      this.pushEvent?.({ event: "session.handoff", params: { sessionId: sessionId2, requestId, reason, note, deadlineAt: h.deadlineAt } });
    });
    s2.paused = false;
    if (result.resumed)
      s2.resumeNote = { note: result.note ?? "", elapsedMs: result.elapsedMs, ts: Date.now() };
    this.pushEvent?.({ event: "session.state", params: { sessionId: sessionId2, paused: false } });
    if (result.note)
      return { ...result, note: result.note };
    return result;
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
    return join5(dir, safe + ".json");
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
class SessionManager2 {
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
          const out = join6(base, `${Date.now()}-${rec.id}-${safe}`);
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
    if (!s2.activeTab)
      throw new BrowserError(ErrorCodes.NOT_FOUND, "该会话还没有打开的标签页；先调用 browser_open");
    return s2.activeTab;
  }
  tab(s2, id) {
    if (!id)
      return this.active(s2);
    const t = s2.tabs.find((x) => x.id === id);
    if (!t)
      throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到标签页 ${id}`);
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
  async observe(s2, tab2, detail = "outline", within, budget, cursor) {
    const { snap, elements } = await takeSnapshotWithElements({ page: tab2.page, cdp: tab2.cdp, tab: tab2.id, detail, within, budget, previous: tab2.snapshot, cursor });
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
    const snap = await this.observe(s2, tab2, opts2.detail ?? "outline", opts2.within, opts2.budget, opts2.cursor);
    if (opts2.cursor) {
      return { ...snap, sid: tab2.snapshot?.sid ?? snap.sid };
    }
    return snap;
  }
  async settle(tab2, mode = "dom", quietMs = 300, timeoutMs = 5000) {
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
        })(${quietMs}, ${timeoutMs})`);
    } catch {}
    if (mode === "network")
      await this.waitNetworkIdle(tab2, quietMs + 200, timeoutMs);
  }
  async waitNetworkIdle(tab2, quietMs = 500, timeoutMs = 5000) {
    const deadline2 = Date.now() + timeoutMs;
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
        return { name: entry.name };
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
      try {
        const r = await performStep({ tab: tab2, session: s2, step, timeoutMs: params.timeoutMs ?? 15000 });
        const res = { index: i, type: step.type, ok: true, durationMs: Date.now() - t02, ...r };
        results.push(res);
        this.pushEvent?.({ event: "page.action", params: { sessionId: sessionId2, tab: tab2.id, step, result: res, ts: Date.now() } });
        await this.settle(tab2, params.settle ?? "dom");
        tab2.journal.push("action", `${step.type} ${JSON.stringify(step.ref ?? step.key ?? "")} ok`);
      } catch (e) {
        const code2 = e?.code ?? ErrorCodes.INTERNAL;
        const res = { index: i, type: step.type, ok: false, code: code2, message: String(e?.message ?? e), durationMs: Date.now() - t02 };
        tab2.journal.push("action", `${step.type} failed [${code2}]`);
        results.push(res);
        this.pushEvent?.({ event: "page.action", params: { sessionId: sessionId2, tab: tab2, step, result: res, ts: Date.now() } });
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
      const timeoutMs = Math.max(1000, Number(s2.policy.confirmTimeoutMs ?? 60000));
      const timeout = setTimeout(() => {
        if (s2.pendingConfirms.delete(requestId))
          resolve(false);
      }, timeoutMs);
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
installSessionExt(SessionManager2);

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
  "session.forget"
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
var clients = new Set;
function log(...args) {
  process.stderr.write(`[daemon] ${args.map((a) => typeof a === "string" ? a : JSON.stringify(a)).join(" ")}
`);
}
function daemonFile() {
  return join7(paths().data, "daemon.json");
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
    writeFileSync2(join7(p.data, "daemon.error.json"), JSON.stringify({ code: e?.code ?? "INTERNAL", message: String(e?.message ?? e) }, null, 2));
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
  const manager = new SessionManager2(kernel, events);
  const httpServer = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, version: VERSION, pid: process.pid, kernel: kernel.info }));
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
      }
    });
  });
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const port = httpServer.address().port;
  const info = { pid: process.pid, port, token, version: VERSION, startedAt: Date.now() };
  writeFileSync2(daemonFile(), JSON.stringify(info, null, 2));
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
          unlinkSync(f);
      }
    } catch {}
    process.exit(code2);
  };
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
      return { version: VERSION, protocol: PROTOCOL_VERSION, pid: process.pid, kernel: kernel.info, kernelAlive: kernel.isAlive(), kernelRestarts: manager.kernelRestarts, sessions: manager.list().length };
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
        folded: snap.folded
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
      return await manager.net(p.sessionId, { op: p.op, pattern: p.pattern, tab: p.tab, limit: p.limit });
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
