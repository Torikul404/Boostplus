(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // node_modules/@capacitor/core/dist/index.js
  var ExceptionCode, CapacitorException, getPlatformId, createCapacitor, initCapacitorGlobal, Capacitor, registerPlugin, WebPlugin, encode, decode, CapacitorCookiesPluginWeb, CapacitorCookies, readBlobAsBase64, normalizeHttpHeaders, buildUrlParams, buildRequestInit, CapacitorHttpPluginWeb, CapacitorHttp, SystemBarsStyle, SystemBarType, SystemBarsPluginWeb, SystemBars;
  var init_dist = __esm({
    "node_modules/@capacitor/core/dist/index.js"() {
      (function(ExceptionCode2) {
        ExceptionCode2["Unimplemented"] = "UNIMPLEMENTED";
        ExceptionCode2["Unavailable"] = "UNAVAILABLE";
      })(ExceptionCode || (ExceptionCode = {}));
      CapacitorException = class extends Error {
        constructor(message, code, data) {
          super(message);
          this.message = message;
          this.code = code;
          this.data = data;
        }
      };
      getPlatformId = (win) => {
        var _a, _b;
        if (win === null || win === void 0 ? void 0 : win.androidBridge) {
          return "android";
        } else if ((_b = (_a = win === null || win === void 0 ? void 0 : win.webkit) === null || _a === void 0 ? void 0 : _a.messageHandlers) === null || _b === void 0 ? void 0 : _b.bridge) {
          return "ios";
        } else {
          return "web";
        }
      };
      createCapacitor = (win) => {
        const capCustomPlatform = win.CapacitorCustomPlatform || null;
        const cap = win.Capacitor || {};
        const Plugins = cap.Plugins = cap.Plugins || {};
        const getPlatform = () => {
          return capCustomPlatform !== null ? capCustomPlatform.name : getPlatformId(win);
        };
        const isNativePlatform = () => getPlatform() !== "web";
        const isPluginAvailable = (pluginName) => {
          const plugin = registeredPlugins.get(pluginName);
          if (plugin === null || plugin === void 0 ? void 0 : plugin.platforms.has(getPlatform())) {
            return true;
          }
          if (getPluginHeader(pluginName)) {
            return true;
          }
          return false;
        };
        const getPluginHeader = (pluginName) => {
          var _a;
          return (_a = cap.PluginHeaders) === null || _a === void 0 ? void 0 : _a.find((h) => h.name === pluginName);
        };
        const handleError = (err) => win.console.error(err);
        const registeredPlugins = /* @__PURE__ */ new Map();
        const registerPlugin2 = (pluginName, jsImplementations = {}) => {
          const registeredPlugin = registeredPlugins.get(pluginName);
          if (registeredPlugin) {
            console.warn(`Capacitor plugin "${pluginName}" already registered. Cannot register plugins twice.`);
            return registeredPlugin.proxy;
          }
          const platform = getPlatform();
          const pluginHeader = getPluginHeader(pluginName);
          let jsImplementation;
          const loadPluginImplementation = async () => {
            if (!jsImplementation && platform in jsImplementations) {
              jsImplementation = typeof jsImplementations[platform] === "function" ? jsImplementation = await jsImplementations[platform]() : jsImplementation = jsImplementations[platform];
            } else if (capCustomPlatform !== null && !jsImplementation && "web" in jsImplementations) {
              jsImplementation = typeof jsImplementations["web"] === "function" ? jsImplementation = await jsImplementations["web"]() : jsImplementation = jsImplementations["web"];
            }
            return jsImplementation;
          };
          const createPluginMethod = (impl, prop) => {
            var _a, _b;
            if (pluginHeader) {
              const methodHeader = pluginHeader === null || pluginHeader === void 0 ? void 0 : pluginHeader.methods.find((m) => prop === m.name);
              if (methodHeader) {
                if (methodHeader.rtype === "promise") {
                  return (options) => cap.nativePromise(pluginName, prop.toString(), options);
                } else {
                  return (options, callback) => cap.nativeCallback(pluginName, prop.toString(), options, callback);
                }
              } else if (impl) {
                return (_a = impl[prop]) === null || _a === void 0 ? void 0 : _a.bind(impl);
              }
            } else if (impl) {
              return (_b = impl[prop]) === null || _b === void 0 ? void 0 : _b.bind(impl);
            } else {
              throw new CapacitorException(`"${pluginName}" plugin is not implemented on ${platform}`, ExceptionCode.Unimplemented);
            }
          };
          const createPluginMethodWrapper = (prop) => {
            let remove;
            const wrapper = (...args) => {
              const p = loadPluginImplementation().then((impl) => {
                const fn = createPluginMethod(impl, prop);
                if (fn) {
                  const p2 = fn(...args);
                  remove = p2 === null || p2 === void 0 ? void 0 : p2.remove;
                  return p2;
                } else {
                  throw new CapacitorException(`"${pluginName}.${prop}()" is not implemented on ${platform}`, ExceptionCode.Unimplemented);
                }
              });
              if (prop === "addListener") {
                p.remove = async () => remove();
              }
              return p;
            };
            wrapper.toString = () => `${prop.toString()}() { [capacitor code] }`;
            Object.defineProperty(wrapper, "name", {
              value: prop,
              writable: false,
              configurable: false
            });
            return wrapper;
          };
          const addListener = createPluginMethodWrapper("addListener");
          const removeListener = createPluginMethodWrapper("removeListener");
          const addListenerNative = (eventName, callback) => {
            const call = addListener({ eventName }, callback).then((callbackId) => callbackId);
            const remove = async () => {
              const callbackId = await call;
              await removeListener({
                eventName,
                callbackId
              });
            };
            const p = new Promise((resolve) => call.then(() => resolve({ remove })));
            p.remove = async () => {
              console.warn(`Using addListener() without 'await' is deprecated.`);
              await remove();
            };
            return p;
          };
          const proxy3 = new Proxy({}, {
            get(_, prop) {
              switch (prop) {
                // https://github.com/facebook/react/issues/20030
                case "$$typeof":
                  return void 0;
                case "toJSON":
                  return () => ({});
                case "addListener":
                  return pluginHeader ? addListenerNative : addListener;
                case "removeListener":
                  return removeListener;
                default:
                  return createPluginMethodWrapper(prop);
              }
            }
          });
          Plugins[pluginName] = proxy3;
          registeredPlugins.set(pluginName, {
            name: pluginName,
            proxy: proxy3,
            platforms: /* @__PURE__ */ new Set([...Object.keys(jsImplementations), ...pluginHeader ? [platform] : []])
          });
          return proxy3;
        };
        if (!cap.convertFileSrc) {
          cap.convertFileSrc = (filePath) => filePath;
        }
        cap.getPlatform = getPlatform;
        cap.handleError = handleError;
        cap.isNativePlatform = isNativePlatform;
        cap.isPluginAvailable = isPluginAvailable;
        cap.registerPlugin = registerPlugin2;
        cap.Exception = CapacitorException;
        cap.DEBUG = !!cap.DEBUG;
        cap.isLoggingEnabled = !!cap.isLoggingEnabled;
        return cap;
      };
      initCapacitorGlobal = (win) => win.Capacitor = createCapacitor(win);
      Capacitor = /* @__PURE__ */ initCapacitorGlobal(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
      registerPlugin = Capacitor.registerPlugin;
      WebPlugin = class {
        constructor() {
          this.listeners = {};
          this.retainedEventArguments = {};
          this.windowListeners = {};
        }
        addListener(eventName, listenerFunc) {
          let firstListener = false;
          const listeners = this.listeners[eventName];
          if (!listeners) {
            this.listeners[eventName] = [];
            firstListener = true;
          }
          this.listeners[eventName].push(listenerFunc);
          const windowListener = this.windowListeners[eventName];
          if (windowListener && !windowListener.registered) {
            this.addWindowListener(windowListener);
          }
          if (firstListener) {
            this.sendRetainedArgumentsForEvent(eventName);
          }
          const remove = async () => this.removeListener(eventName, listenerFunc);
          const p = Promise.resolve({ remove });
          return p;
        }
        async removeAllListeners() {
          this.listeners = {};
          for (const listener in this.windowListeners) {
            this.removeWindowListener(this.windowListeners[listener]);
          }
          this.windowListeners = {};
        }
        notifyListeners(eventName, data, retainUntilConsumed) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            if (retainUntilConsumed) {
              let args = this.retainedEventArguments[eventName];
              if (!args) {
                args = [];
              }
              args.push(data);
              this.retainedEventArguments[eventName] = args;
            }
            return;
          }
          listeners.forEach((listener) => listener(data));
        }
        hasListeners(eventName) {
          var _a;
          return !!((_a = this.listeners[eventName]) === null || _a === void 0 ? void 0 : _a.length);
        }
        registerWindowListener(windowEventName, pluginEventName) {
          this.windowListeners[pluginEventName] = {
            registered: false,
            windowEventName,
            pluginEventName,
            handler: (event) => {
              this.notifyListeners(pluginEventName, event);
            }
          };
        }
        unimplemented(msg = "not implemented") {
          return new Capacitor.Exception(msg, ExceptionCode.Unimplemented);
        }
        unavailable(msg = "not available") {
          return new Capacitor.Exception(msg, ExceptionCode.Unavailable);
        }
        async removeListener(eventName, listenerFunc) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            return;
          }
          const index = listeners.indexOf(listenerFunc);
          if (index !== -1) {
            this.listeners[eventName].splice(index, 1);
          }
          if (!this.listeners[eventName].length) {
            this.removeWindowListener(this.windowListeners[eventName]);
          }
        }
        addWindowListener(handle) {
          window.addEventListener(handle.windowEventName, handle.handler);
          handle.registered = true;
        }
        removeWindowListener(handle) {
          if (!handle) {
            return;
          }
          window.removeEventListener(handle.windowEventName, handle.handler);
          handle.registered = false;
        }
        sendRetainedArgumentsForEvent(eventName) {
          const args = this.retainedEventArguments[eventName];
          if (!args) {
            return;
          }
          delete this.retainedEventArguments[eventName];
          args.forEach((arg) => {
            this.notifyListeners(eventName, arg);
          });
        }
      };
      encode = (str) => encodeURIComponent(str).replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent).replace(/[()]/g, escape);
      decode = (str) => str.replace(/(%[\dA-F]{2})+/gi, decodeURIComponent);
      CapacitorCookiesPluginWeb = class extends WebPlugin {
        async getCookies() {
          const cookies = document.cookie;
          const cookieMap = {};
          cookies.split(";").forEach((cookie) => {
            if (cookie.length <= 0)
              return;
            let [key, value] = cookie.replace(/=/, "CAP_COOKIE").split("CAP_COOKIE");
            key = decode(key).trim();
            value = decode(value).trim();
            cookieMap[key] = value;
          });
          return cookieMap;
        }
        async setCookie(options) {
          try {
            const encodedKey = encode(options.key);
            const encodedValue = encode(options.value);
            const expires = options.expires ? `; expires=${options.expires.replace("expires=", "")}` : "";
            const path = (options.path || "/").replace("path=", "");
            const domain = options.url != null && options.url.length > 0 ? `domain=${options.url}` : "";
            document.cookie = `${encodedKey}=${encodedValue || ""}${expires}; path=${path}; ${domain};`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async deleteCookie(options) {
          try {
            document.cookie = `${options.key}=; Max-Age=0`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearCookies() {
          try {
            const cookies = document.cookie.split(";") || [];
            for (const cookie of cookies) {
              document.cookie = cookie.replace(/^ +/, "").replace(/=.*/, `=;expires=${(/* @__PURE__ */ new Date()).toUTCString()};path=/`);
            }
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearAllCookies() {
          try {
            await this.clearCookies();
          } catch (error) {
            return Promise.reject(error);
          }
        }
      };
      CapacitorCookies = registerPlugin("CapacitorCookies", {
        web: () => new CapacitorCookiesPluginWeb()
      });
      readBlobAsBase64 = async (blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64String = reader.result;
          resolve(base64String.indexOf(",") >= 0 ? base64String.split(",")[1] : base64String);
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(blob);
      });
      normalizeHttpHeaders = (headers = {}) => {
        const originalKeys = Object.keys(headers);
        const loweredKeys = Object.keys(headers).map((k) => k.toLocaleLowerCase());
        const normalized = loweredKeys.reduce((acc, key, index) => {
          acc[key] = headers[originalKeys[index]];
          return acc;
        }, {});
        return normalized;
      };
      buildUrlParams = (params, shouldEncode = true) => {
        if (!params)
          return null;
        const output = Object.entries(params).reduce((accumulator, entry) => {
          const [key, value] = entry;
          let encodedValue;
          let item;
          if (Array.isArray(value)) {
            item = "";
            value.forEach((str) => {
              encodedValue = shouldEncode ? encodeURIComponent(str) : str;
              item += `${key}=${encodedValue}&`;
            });
            item.slice(0, -1);
          } else {
            encodedValue = shouldEncode ? encodeURIComponent(value) : value;
            item = `${key}=${encodedValue}`;
          }
          return `${accumulator}&${item}`;
        }, "");
        return output.substr(1);
      };
      buildRequestInit = (options, extra = {}) => {
        const output = Object.assign({ method: options.method || "GET", headers: options.headers }, extra);
        const headers = normalizeHttpHeaders(options.headers);
        const type = headers["content-type"] || "";
        if (typeof options.data === "string") {
          output.body = options.data;
        } else if (type.includes("application/x-www-form-urlencoded")) {
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(options.data || {})) {
            params.set(key, value);
          }
          output.body = params.toString();
        } else if (type.includes("multipart/form-data") || options.data instanceof FormData) {
          const form = new FormData();
          if (options.data instanceof FormData) {
            options.data.forEach((value, key) => {
              form.append(key, value);
            });
          } else {
            for (const key of Object.keys(options.data)) {
              form.append(key, options.data[key]);
            }
          }
          output.body = form;
          const headers2 = new Headers(output.headers);
          headers2.delete("content-type");
          output.headers = headers2;
        } else if (type.includes("application/json") || typeof options.data === "object") {
          output.body = JSON.stringify(options.data);
        }
        return output;
      };
      CapacitorHttpPluginWeb = class extends WebPlugin {
        /**
         * Perform an Http request given a set of options
         * @param options Options to build the HTTP request
         */
        async request(options) {
          const requestInit = buildRequestInit(options, options.webFetchExtra);
          const urlParams = buildUrlParams(options.params, options.shouldEncodeUrlParams);
          const url = urlParams ? `${options.url}?${urlParams}` : options.url;
          const response = await fetch(url, requestInit);
          const contentType = response.headers.get("content-type") || "";
          let { responseType = "text" } = response.ok ? options : {};
          if (contentType.includes("application/json")) {
            responseType = "json";
          }
          let data;
          let blob;
          switch (responseType) {
            case "arraybuffer":
            case "blob":
              blob = await response.blob();
              data = await readBlobAsBase64(blob);
              break;
            case "json":
              data = await response.json();
              break;
            case "document":
            case "text":
            default:
              data = await response.text();
          }
          const headers = {};
          response.headers.forEach((value, key) => {
            headers[key] = value;
          });
          return {
            data,
            headers,
            status: response.status,
            url: response.url
          };
        }
        /**
         * Perform an Http GET request given a set of options
         * @param options Options to build the HTTP request
         */
        async get(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "GET" }));
        }
        /**
         * Perform an Http POST request given a set of options
         * @param options Options to build the HTTP request
         */
        async post(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "POST" }));
        }
        /**
         * Perform an Http PUT request given a set of options
         * @param options Options to build the HTTP request
         */
        async put(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "PUT" }));
        }
        /**
         * Perform an Http PATCH request given a set of options
         * @param options Options to build the HTTP request
         */
        async patch(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "PATCH" }));
        }
        /**
         * Perform an Http DELETE request given a set of options
         * @param options Options to build the HTTP request
         */
        async delete(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "DELETE" }));
        }
      };
      CapacitorHttp = registerPlugin("CapacitorHttp", {
        web: () => new CapacitorHttpPluginWeb()
      });
      (function(SystemBarsStyle2) {
        SystemBarsStyle2["Dark"] = "DARK";
        SystemBarsStyle2["Light"] = "LIGHT";
        SystemBarsStyle2["Default"] = "DEFAULT";
      })(SystemBarsStyle || (SystemBarsStyle = {}));
      (function(SystemBarType2) {
        SystemBarType2["StatusBar"] = "StatusBar";
        SystemBarType2["NavigationBar"] = "NavigationBar";
      })(SystemBarType || (SystemBarType = {}));
      SystemBarsPluginWeb = class extends WebPlugin {
        async setStyle() {
          this.unavailable("not available for web");
        }
        async getStyle() {
          throw this.unavailable("not available for web");
        }
        async setAnimation() {
          this.unavailable("not available for web");
        }
        async show() {
          this.unavailable("not available for web");
        }
        async hide() {
          this.unavailable("not available for web");
        }
      };
      SystemBars = registerPlugin("SystemBars", {
        web: () => new SystemBarsPluginWeb()
      });
    }
  });

  // node_modules/@capacitor/app/dist/esm/definitions.js
  var init_definitions = __esm({
    "node_modules/@capacitor/app/dist/esm/definitions.js"() {
    }
  });

  // node_modules/@capacitor/app/dist/esm/web.js
  var web_exports = {};
  __export(web_exports, {
    AppWeb: () => AppWeb
  });
  var AppWeb;
  var init_web = __esm({
    "node_modules/@capacitor/app/dist/esm/web.js"() {
      init_dist();
      AppWeb = class extends WebPlugin {
        constructor() {
          super();
          this.handleVisibilityChange = () => {
            const data = {
              isActive: document.hidden !== true
            };
            this.notifyListeners("appStateChange", data);
            if (document.hidden) {
              this.notifyListeners("pause", null);
            } else {
              this.notifyListeners("resume", null);
            }
          };
          document.addEventListener("visibilitychange", this.handleVisibilityChange, false);
        }
        exitApp() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getInfo() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getLaunchUrl() {
          return { url: "" };
        }
        async getState() {
          return { isActive: document.hidden !== true };
        }
        async minimizeApp() {
          throw this.unimplemented("Not implemented on web.");
        }
        async toggleBackButtonHandler() {
          throw this.unimplemented("Not implemented on web.");
        }
        async toggleEdgeGestureHandler() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getAppLanguage() {
          return {
            value: navigator.language.split("-")[0].toLowerCase()
          };
        }
      };
    }
  });

  // node_modules/@capacitor/app/dist/esm/index.js
  var App;
  var init_esm = __esm({
    "node_modules/@capacitor/app/dist/esm/index.js"() {
      init_dist();
      init_definitions();
      App = registerPlugin("App", {
        web: () => Promise.resolve().then(() => (init_web(), web_exports)).then((m) => new m.AppWeb())
      });
    }
  });

  // node_modules/@capacitor/splash-screen/dist/esm/web.js
  var web_exports2 = {};
  __export(web_exports2, {
    SplashScreenWeb: () => SplashScreenWeb
  });
  var SplashScreenWeb;
  var init_web2 = __esm({
    "node_modules/@capacitor/splash-screen/dist/esm/web.js"() {
      init_dist();
      SplashScreenWeb = class extends WebPlugin {
        async show(_options) {
          return void 0;
        }
        async hide(_options) {
          return void 0;
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/definitions.js
  var StorageErrorType, KeychainAccess, StorageError;
  var init_definitions2 = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/definitions.js"() {
      (function(StorageErrorType2) {
        StorageErrorType2["missingKey"] = "missingKey";
        StorageErrorType2["invalidData"] = "invalidData";
        StorageErrorType2["osError"] = "osError";
        StorageErrorType2["unknownError"] = "unknownError";
        StorageErrorType2["missingPrefix"] = "missingPrefix";
      })(StorageErrorType || (StorageErrorType = {}));
      (function(KeychainAccess2) {
        KeychainAccess2[KeychainAccess2["whenUnlocked"] = 0] = "whenUnlocked";
        KeychainAccess2[KeychainAccess2["whenUnlockedThisDeviceOnly"] = 1] = "whenUnlockedThisDeviceOnly";
        KeychainAccess2[KeychainAccess2["afterFirstUnlock"] = 2] = "afterFirstUnlock";
        KeychainAccess2[KeychainAccess2["afterFirstUnlockThisDeviceOnly"] = 3] = "afterFirstUnlockThisDeviceOnly";
        KeychainAccess2[KeychainAccess2["whenPasscodeSetThisDeviceOnly"] = 4] = "whenPasscodeSetThisDeviceOnly";
      })(KeychainAccess || (KeychainAccess = {}));
      StorageError = class extends Error {
        constructor(message, code) {
          super(message);
          this.name = "StorageError";
          this.code = code;
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/base.js
  function isStorageErrorType(value) {
    return Object.values(StorageErrorType).includes(value);
  }
  function parseISODate(isoDate) {
    const match = isoDateRE.exec(isoDate);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      const hour = Number(match[4]);
      const minute = Number(match[5]);
      const second = Number(match[6]);
      const millis = Number(match[7]);
      const epochTime = Date.UTC(year, month, day, hour, minute, second, millis);
      return new Date(epochTime);
    }
    return null;
  }
  var SecureStorageBase, isoDateRE;
  var init_base = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/base.js"() {
      init_dist();
      init_definitions2();
      SecureStorageBase = class _SecureStorageBase extends WebPlugin {
        constructor() {
          super(...arguments);
          this.prefix = "capacitor-storage_";
          this.sync = false;
          this.access = KeychainAccess.whenUnlocked;
        }
        static missingKey() {
          throw new StorageError("No key provided", StorageErrorType.missingKey);
        }
        async setSynchronize(sync) {
          this.sync = sync;
        }
        async getSynchronize() {
          return this.sync;
        }
        async setDefaultKeychainAccess(access) {
          this.access = access;
        }
        async tryOperation(operation) {
          try {
            return await operation();
          } catch (error) {
            if (error instanceof CapacitorException) {
              const code = error.code;
              if (isStorageErrorType(code)) {
                throw new StorageError(error.message, code);
              }
            }
            throw error;
          }
        }
        async get(key, convertDate = true, sync) {
          if (key) {
            const { data } = await this.tryOperation(async () => this.internalGetItem({
              prefixedKey: this.prefixedKey(key),
              sync: sync !== null && sync !== void 0 ? sync : this.sync
            }));
            if (data === null) {
              return null;
            }
            if (convertDate) {
              const date = parseISODate(data);
              if (date) {
                return date;
              }
            }
            try {
              return JSON.parse(data);
            } catch (_a) {
              throw new StorageError("Invalid data", StorageErrorType.invalidData);
            }
          }
          return _SecureStorageBase.missingKey();
        }
        async getItem(key) {
          if (key) {
            const { data } = await this.tryOperation(async () => this.internalGetItem({
              prefixedKey: this.prefixedKey(key),
              sync: this.sync
            }));
            return data;
          }
          return null;
        }
        async set(key, data, convertDate = true, sync, access) {
          if (key) {
            let convertedData = data;
            if (convertDate && data instanceof Date) {
              convertedData = data.toISOString();
            }
            return this.tryOperation(async () => this.internalSetItem({
              prefixedKey: this.prefixedKey(key),
              data: JSON.stringify(convertedData),
              sync: sync !== null && sync !== void 0 ? sync : this.sync,
              access: access !== null && access !== void 0 ? access : this.access
            }));
          }
          return _SecureStorageBase.missingKey();
        }
        async setItem(key, value) {
          if (key) {
            return this.tryOperation(async () => this.internalSetItem({
              prefixedKey: this.prefixedKey(key),
              data: value,
              sync: this.sync,
              access: this.access
            }));
          }
          return _SecureStorageBase.missingKey();
        }
        async remove(key, sync) {
          if (key) {
            const { success } = await this.tryOperation(async () => this.internalRemoveItem({
              prefixedKey: this.prefixedKey(key),
              sync: sync !== null && sync !== void 0 ? sync : this.sync
            }));
            return success;
          }
          return _SecureStorageBase.missingKey();
        }
        async removeItem(key) {
          if (key) {
            await this.tryOperation(async () => this.internalRemoveItem({
              prefixedKey: this.prefixedKey(key),
              sync: this.sync
            }));
            return;
          }
          _SecureStorageBase.missingKey();
        }
        async clear(sync) {
          await this.tryOperation(async () => this.internalClearItemsWithPrefix({
            prefix: this.prefix,
            sync: sync !== null && sync !== void 0 ? sync : this.sync
          }));
        }
        async keys(sync) {
          const { keys } = await this.tryOperation(async () => this.internalGetPrefixedKeys({
            prefix: this.prefix,
            sync: sync !== null && sync !== void 0 ? sync : this.sync
          }));
          const prefixLength = this.prefix.length;
          return keys.map((key) => key.slice(prefixLength));
        }
        async getKeyPrefix() {
          return this.prefix;
        }
        async setKeyPrefix(prefix) {
          if (prefix.trim().length === 0) {
            throw new StorageError("Blank prefix provided", StorageErrorType.missingPrefix);
          }
          this.prefix = prefix;
        }
        prefixedKey(key) {
          return this.prefix + key;
        }
      };
      isoDateRE = /^"(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z"$/u;
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/web.js
  var web_exports3 = {};
  __export(web_exports3, {
    SecureStorageWeb: () => SecureStorageWeb
  });
  var SecureStorageWeb;
  var init_web3 = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/web.js"() {
      init_base();
      SecureStorageWeb = class extends SecureStorageBase {
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async internalGetItem(options) {
          return { data: localStorage.getItem(options.prefixedKey) };
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async internalSetItem(options) {
          localStorage.setItem(options.prefixedKey, options.data);
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async internalRemoveItem(options) {
          const item = localStorage.getItem(options.prefixedKey);
          if (item !== null) {
            localStorage.removeItem(options.prefixedKey);
            return { success: true };
          }
          return { success: false };
        }
        // @native
        async internalClearItemsWithPrefix(options) {
          const { keys } = await this.internalGetPrefixedKeys(options);
          for (const key of keys) {
            localStorage.removeItem(key);
          }
        }
        // @native
        // eslint-disable-next-line @typescript-eslint/require-await
        async internalGetPrefixedKeys(options) {
          const keys = [];
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key === null || key === void 0 ? void 0 : key.startsWith(options.prefix)) {
              keys.push(key);
            }
          }
          return { keys };
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/native.js
  var native_exports = {};
  __export(native_exports, {
    SecureStorageNative: () => SecureStorageNative
  });
  var SecureStorageNative;
  var init_native = __esm({
    "node_modules/@aparajita/capacitor-secure-storage/dist/esm/native.js"() {
      init_base();
      SecureStorageNative = class extends SecureStorageBase {
        constructor(capProxy) {
          super();
          const proxy3 = capProxy;
          this.internalGetItem = proxy3.internalGetItem;
          this.internalSetItem = proxy3.internalSetItem;
          this.internalRemoveItem = proxy3.internalRemoveItem;
          this.internalClearItemsWithPrefix = proxy3.internalClearItemsWithPrefix;
          this.internalGetPrefixedKeys = proxy3.internalGetPrefixedKeys;
        }
        // @native
        async internalGetItem(_options) {
          return { data: "" };
        }
        // @native
        async internalSetItem(_options) {
        }
        // @native
        async internalRemoveItem(_options) {
          return { success: true };
        }
        // @native
        async internalClearItemsWithPrefix(_options) {
        }
        // @native
        async internalGetPrefixedKeys(_options) {
          return { keys: [] };
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-biometric-auth/dist/esm/definitions.js
  function isBiometryErrorType(value) {
    return typeof value === "string" && // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    Object.values(BiometryErrorType).includes(value);
  }
  var BiometryType, AndroidBiometryStrength, BiometryErrorType, BiometryError;
  var init_definitions3 = __esm({
    "node_modules/@aparajita/capacitor-biometric-auth/dist/esm/definitions.js"() {
      (function(BiometryType2) {
        BiometryType2[BiometryType2["none"] = 0] = "none";
        BiometryType2[BiometryType2["touchId"] = 1] = "touchId";
        BiometryType2[BiometryType2["faceId"] = 2] = "faceId";
        BiometryType2[BiometryType2["fingerprintAuthentication"] = 3] = "fingerprintAuthentication";
        BiometryType2[BiometryType2["faceAuthentication"] = 4] = "faceAuthentication";
        BiometryType2[BiometryType2["irisAuthentication"] = 5] = "irisAuthentication";
      })(BiometryType || (BiometryType = {}));
      (function(AndroidBiometryStrength2) {
        AndroidBiometryStrength2[AndroidBiometryStrength2["weak"] = 0] = "weak";
        AndroidBiometryStrength2[AndroidBiometryStrength2["strong"] = 1] = "strong";
      })(AndroidBiometryStrength || (AndroidBiometryStrength = {}));
      (function(BiometryErrorType2) {
        BiometryErrorType2["none"] = "";
        BiometryErrorType2["appCancel"] = "appCancel";
        BiometryErrorType2["authenticationFailed"] = "authenticationFailed";
        BiometryErrorType2["invalidContext"] = "invalidContext";
        BiometryErrorType2["notInteractive"] = "notInteractive";
        BiometryErrorType2["passcodeNotSet"] = "passcodeNotSet";
        BiometryErrorType2["systemCancel"] = "systemCancel";
        BiometryErrorType2["userCancel"] = "userCancel";
        BiometryErrorType2["userFallback"] = "userFallback";
        BiometryErrorType2["biometryLockout"] = "biometryLockout";
        BiometryErrorType2["biometryNotAvailable"] = "biometryNotAvailable";
        BiometryErrorType2["biometryNotEnrolled"] = "biometryNotEnrolled";
        BiometryErrorType2["noDeviceCredential"] = "noDeviceCredential";
      })(BiometryErrorType || (BiometryErrorType = {}));
      BiometryError = class _BiometryError extends Error {
        constructor(message, code) {
          super(message);
          this.code = code;
          this.name = "BiometryError";
          Object.setPrototypeOf(this, _BiometryError.prototype);
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-biometric-auth/dist/esm/biometry-names.js
  function getBiometryName(type) {
    return kBiometryTypeNameMap[type] || "";
  }
  var kBiometryTypeNameMap;
  var init_biometry_names = __esm({
    "node_modules/@aparajita/capacitor-biometric-auth/dist/esm/biometry-names.js"() {
      init_definitions3();
      kBiometryTypeNameMap = {
        [BiometryType.none]: "",
        [BiometryType.touchId]: "Touch ID",
        [BiometryType.faceId]: "Face ID",
        [BiometryType.fingerprintAuthentication]: "Fingerprint Authentication",
        [BiometryType.faceAuthentication]: "Face Authentication",
        [BiometryType.irisAuthentication]: "Iris Authentication"
      };
    }
  });

  // node_modules/@aparajita/capacitor-biometric-auth/dist/esm/base.js
  var BiometricAuthBase;
  var init_base2 = __esm({
    "node_modules/@aparajita/capacitor-biometric-auth/dist/esm/base.js"() {
      init_esm();
      init_dist();
      init_definitions3();
      BiometricAuthBase = class extends WebPlugin {
        async authenticate(options) {
          try {
            await this.internalAuthenticate(options);
          } catch (error) {
            throw error instanceof CapacitorException && isBiometryErrorType(error.code) ? new BiometryError(error.message, error.code) : error;
          }
        }
        async addResumeListener(listener) {
          return App.addListener("appStateChange", ({ isActive }) => {
            if (isActive) {
              ;
              (async () => {
                try {
                  const info = await this.checkBiometry();
                  listener(info);
                } catch (error) {
                  console.error(error);
                }
              })();
            }
          });
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-biometric-auth/dist/esm/web.js
  var web_exports4 = {};
  __export(web_exports4, {
    BiometricAuthWeb: () => BiometricAuthWeb
  });
  function toBiometryType(value) {
    return Object.values(BiometryType).filter((type) => typeof type === "number").find((type) => type === value || BiometryType[type] === value);
  }
  var BiometricAuthWeb;
  var init_web4 = __esm({
    "node_modules/@aparajita/capacitor-biometric-auth/dist/esm/web.js"() {
      init_base2();
      init_biometry_names();
      init_definitions3();
      BiometricAuthWeb = class extends BiometricAuthBase {
        constructor() {
          super(...arguments);
          this.biometryTypes = [];
          this.biometryIsEnrolled = false;
          this.deviceIsSecure = false;
        }
        hasStrongBiometry() {
          return this.biometryTypes.some((type) => type === BiometryType.faceId || type === BiometryType.touchId || type === BiometryType.fingerprintAuthentication);
        }
        availability(isSupported) {
          if (!isSupported) {
            return {
              reason: "No biometry is available",
              code: BiometryErrorType.biometryNotAvailable
            };
          }
          if (!this.biometryIsEnrolled) {
            return {
              reason: "Biometry is not enrolled",
              code: BiometryErrorType.biometryNotEnrolled
            };
          }
          return { reason: "", code: BiometryErrorType.none };
        }
        // On the web, return the fake biometry set by setBiometryType().
        async checkBiometry() {
          var _a;
          const weak = this.availability(this.biometryTypes.length > 0);
          const strong = this.availability(this.hasStrongBiometry());
          return {
            isAvailable: weak.code === BiometryErrorType.none,
            strongBiometryIsAvailable: strong.code === BiometryErrorType.none,
            biometryType: (_a = this.biometryTypes[0]) !== null && _a !== void 0 ? _a : BiometryType.none,
            biometryTypes: this.biometryTypes,
            deviceIsSecure: this.deviceIsSecure,
            reason: weak.reason,
            code: weak.code,
            strongReason: strong.reason,
            strongCode: strong.code
          };
        }
        // On the web, fake authentication with a confirm dialog.
        async internalAuthenticate(options) {
          const result = await this.checkBiometry();
          if (result.isAvailable && // oxlint-disable-next-line no-alert
          confirm(
            // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- we want to use the default value if options?.reason is an empty string
            (options === null || options === void 0 ? void 0 : options.reason) || `Authenticate with ${result.biometryTypes.map((type) => getBiometryName(type)).join(" or ")}?`
          )) {
            return;
          }
          if (options === null || options === void 0 ? void 0 : options.allowDeviceCredential) {
            if (result.deviceIsSecure) {
              if (confirm("Authenticate with device security?")) {
                return;
              }
              throw new BiometryError("User cancelled", BiometryErrorType.userCancel);
            }
            if (!result.isAvailable) {
              throw new BiometryError("Device is not secure", BiometryErrorType.noDeviceCredential);
            }
          } else if (!result.isAvailable) {
            throw result.biometryType === BiometryType.none ? new BiometryError("Biometry is not available", BiometryErrorType.biometryNotAvailable) : new BiometryError("Biometry is not enrolled", BiometryErrorType.biometryNotEnrolled);
          }
          throw new BiometryError("User cancelled", BiometryErrorType.userCancel);
        }
        // Web only, used for simulating biometric authentication.
        async setBiometryType(type) {
          if (type === void 0) {
            return;
          }
          const requested = Array.isArray(type) ? type : [type];
          const types = requested.map((value) => toBiometryType(value)).filter((value) => value !== void 0);
          if (types.length === 0 && requested.length > 0) {
            return;
          }
          this.biometryTypes = types.filter((value) => value !== BiometryType.none);
        }
        // Web only, used for simulating biometry enrollment.
        async setBiometryIsEnrolled(isEnrolled) {
          this.biometryIsEnrolled = isEnrolled;
        }
        // Web only, used for simulating device unlock security.
        async setDeviceIsSecure(isSecure) {
          this.deviceIsSecure = isSecure;
        }
      };
    }
  });

  // node_modules/@aparajita/capacitor-biometric-auth/dist/esm/native.js
  var native_exports2 = {};
  __export(native_exports2, {
    BiometricAuthNative: () => BiometricAuthNative
  });
  var BiometricAuthNative;
  var init_native2 = __esm({
    "node_modules/@aparajita/capacitor-biometric-auth/dist/esm/native.js"() {
      init_base2();
      init_definitions3();
      BiometricAuthNative = class extends BiometricAuthBase {
        constructor(capProxy) {
          super();
          const proxy3 = capProxy;
          this.checkBiometry = proxy3.checkBiometry;
          this.internalAuthenticate = proxy3.internalAuthenticate;
        }
        // @native
        async checkBiometry() {
          return {
            isAvailable: false,
            strongBiometryIsAvailable: false,
            biometryType: BiometryType.none,
            biometryTypes: [],
            deviceIsSecure: false,
            reason: "",
            code: BiometryErrorType.none,
            strongReason: "",
            strongCode: BiometryErrorType.none
          };
        }
        // @native
        // On native platforms, this will present the native authentication UI.
        async internalAuthenticate(_options) {
        }
        // Web only, used for simulating biometric authentication.
        async setBiometryType(_type) {
          console.warn("setBiometryType() is web only");
        }
        // Web only, used for simulating biometry enrollment.
        async setBiometryIsEnrolled(_isEnrolled) {
          console.warn("setBiometryIsEnrolled() is web only");
        }
        // Web only, used for simulating device security.
        async setDeviceIsSecure(_isSecure) {
          console.warn("setDeviceIsSecure() is web only");
        }
      };
    }
  });

  // native.js
  init_dist();
  init_esm();

  // node_modules/@capacitor/status-bar/dist/esm/index.js
  init_dist();

  // node_modules/@capacitor/status-bar/dist/esm/definitions.js
  var Style;
  (function(Style2) {
    Style2["Dark"] = "DARK";
    Style2["Light"] = "LIGHT";
    Style2["Default"] = "DEFAULT";
  })(Style || (Style = {}));
  var Animation;
  (function(Animation2) {
    Animation2["None"] = "NONE";
    Animation2["Slide"] = "SLIDE";
    Animation2["Fade"] = "FADE";
  })(Animation || (Animation = {}));

  // node_modules/@capacitor/status-bar/dist/esm/index.js
  var StatusBar = registerPlugin("StatusBar");

  // node_modules/@capacitor/splash-screen/dist/esm/index.js
  init_dist();
  var SplashScreen = registerPlugin("SplashScreen", {
    web: () => Promise.resolve().then(() => (init_web2(), web_exports2)).then((m) => new m.SplashScreenWeb())
  });

  // node_modules/@capacitor/push-notifications/dist/esm/index.js
  init_dist();
  var PushNotifications = registerPlugin("PushNotifications", {});

  // node_modules/@aparajita/capacitor-secure-storage/dist/esm/index.js
  init_dist();
  init_definitions2();
  var proxy = registerPlugin("SecureStorage", {
    web: async () => {
      const module = await Promise.resolve().then(() => (init_web3(), web_exports3));
      return new module.SecureStorageWeb();
    },
    ios: async () => {
      const module = await Promise.resolve().then(() => (init_native(), native_exports));
      return new module.SecureStorageNative(proxy);
    },
    android: async () => {
      const module = await Promise.resolve().then(() => (init_native(), native_exports));
      return new module.SecureStorageNative(proxy);
    }
  });

  // node_modules/@aparajita/capacitor-biometric-auth/dist/esm/index.js
  init_dist();
  init_definitions3();
  init_biometry_names();
  var proxy2 = registerPlugin("BiometricAuthNative", {
    web: async () => {
      const module = await Promise.resolve().then(() => (init_web4(), web_exports4));
      return new module.BiometricAuthWeb();
    },
    ios: async () => {
      const module = await Promise.resolve().then(() => (init_native2(), native_exports2));
      return new module.BiometricAuthNative(proxy2);
    },
    android: async () => {
      const module = await Promise.resolve().then(() => (init_native2(), native_exports2));
      return new module.BiometricAuthNative(proxy2);
    }
  });

  // native.js
  (function() {
    "use strict";
    if (!Capacitor.isNativePlatform()) return;
    var w = window, d = document;
    var A = w.PBAuth;
    var K_TOKEN = "pb_admin_token", K_OFF = "pb_lock_off", K_AFTER = "pb_lock_after";
    var noop = function() {
    };
    var locked = true;
    var lockOff = false, lockAfter = 60;
    var secureReady = false;
    var hasToken = !!(A && A.get());
    var authBusy = false, pausedAt = 0;
    var waiters = [];
    function lockActive() {
      return hasToken && !lockOff && secureReady;
    }
    function gate() {
      return locked ? new Promise(function(r) {
        waiters.push(r);
      }) : Promise.resolve();
    }
    function release() {
      locked = false;
      hideLock();
      waiters.splice(0).forEach(function(r) {
        r();
      });
      liveRefresh();
      startPush();
    }
    var css = d.createElement("style");
    css.textContent = "#pbLock{position:fixed;inset:0;z-index:2147483000;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;background:#0b1020;color:#e8ecf8;font:16px/1.4 system-ui,'Hind Siliguri',sans-serif;text-align:center}#pbLock.on{display:flex}#pbLock img{width:132px;height:132px;border-radius:50%}#pbLock b{font-size:18px}#pbLock p{margin:0;opacity:.75;font-size:14px;min-height:20px}#pbLock button{min-height:48px;padding:0 26px;border-radius:12px;border:0;font:700 16px system-ui,'Hind Siliguri',sans-serif;background:#7c3aed;color:#fff}#pbLock button.alt{background:transparent;color:#aab2c8;font-weight:500;font-size:13px;min-height:40px}#pbLock .row{display:none;flex-direction:column;align-items:center;gap:6px}#pbLock.ask .row{display:flex}#pbLockCard{margin:0 0 12px}#pbLockCard h3{margin:0 0 6px;font-size:15px}#pbLockCard label{display:flex;align-items:center;gap:10px;min-height:44px}#pbLockCard select{min-height:40px;margin-left:auto;border-radius:8px;background:var(--a-field,#10162a);color:inherit;border:1px solid var(--a-field-line,#2a3350);padding:0 8px;font:inherit}#pbLockCard .n{font-size:12.5px;opacity:.7;margin:6px 0 0}";
    d.documentElement.appendChild(css);
    var lockEl = d.createElement("div");
    lockEl.id = "pbLock";
    lockEl.className = "on";
    lockEl.innerHTML = '<img src="icons/admin-192.png" alt=""><b>boostplus Admin</b><p id="pbLockMsg"></p><div class="row"><button type="button" id="pbLockGo">\u{1F513} \u0996\u09C1\u09B2\u09C1\u09A8</button><button type="button" class="alt" id="pbLockOut">\u09B2\u0997\u0986\u0989\u099F \u0995\u09B0\u09C7 \u09A8\u09A4\u09C1\u09A8 \u0995\u09B0\u09C7 \u09A2\u09C1\u0995\u09C1\u09A8</button></div>';
    (d.body || d.documentElement).appendChild(lockEl);
    var msgEl = lockEl.querySelector("#pbLockMsg");
    function setMsg(t) {
      msgEl.textContent = t || "";
    }
    function showLock(ask) {
      lockEl.classList.add("on");
      lockEl.classList.toggle("ask", !!ask);
    }
    function hideLock() {
      lockEl.classList.remove("on", "ask");
      setMsg("");
    }
    lockEl.querySelector("#pbLockGo").addEventListener("click", function() {
      unlock();
    });
    (function() {
      var b = lockEl.querySelector("#pbLockOut"), armed = false;
      b.addEventListener("click", function() {
        if (!armed) {
          armed = true;
          b.textContent = "\u0986\u09AC\u09BE\u09B0 \u099A\u09BE\u09AA\u09C1\u09A8 \u2014 \u098F\u0987 \u09AB\u09CB\u09A8\u09C7\u09B0 \u09B8\u09C7\u09AD \u0995\u09B0\u09BE \u09B2\u0997\u0987\u09A8 \u09AE\u09C1\u099B\u09AC\u09C7";
          setTimeout(function() {
            armed = false;
            b.textContent = "\u09B2\u0997\u0986\u0989\u099F \u0995\u09B0\u09C7 \u09A8\u09A4\u09C1\u09A8 \u0995\u09B0\u09C7 \u09A2\u09C1\u0995\u09C1\u09A8";
          }, 5e3);
          return;
        }
        try {
          if (typeof w.wipeLocal === "function") w.wipeLocal();
        } catch (e) {
        }
        Promise.resolve(A.forget()).then(function() {
          w.location.reload();
        }, noop);
      });
    })();
    async function prompt() {
      await proxy2.authenticate({
        reason: "boostplus Admin \u0996\u09C1\u09B2\u09C1\u09A8",
        cancelTitle: "\u09AC\u09BE\u09A4\u09BF\u09B2",
        allowDeviceCredential: true,
        // আঙুলের ছাপ না চললে ফোনের PIN/প্যাটার্ন
        iosFallbackTitle: "\u09AA\u09BE\u09B8\u0995\u09CB\u09A1",
        androidTitle: "boostplus Admin",
        androidSubtitle: "\u0986\u0999\u09C1\u09B2\u09C7\u09B0 \u099B\u09BE\u09AA / \u09AB\u09C7\u09B8 / \u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8 \u09B2\u0995",
        androidConfirmationRequired: false,
        androidBiometryStrength: AndroidBiometryStrength.weak
      });
    }
    async function unlock() {
      if (authBusy) return;
      authBusy = true;
      showLock(false);
      setMsg("\u09AF\u09BE\u099A\u09BE\u0987 \u099A\u09B2\u099B\u09C7\u2026");
      try {
        await prompt();
        release();
      } catch (e) {
        showLock(true);
        setMsg("\u09B2\u0995 \u0995\u09B0\u09BE \u0986\u099B\u09C7 \u2014 \u0996\u09C1\u09B2\u09A4\u09C7 \u099A\u09BE\u09AA\u09C1\u09A8");
      } finally {
        authBusy = false;
      }
    }
    function wipeWeb() {
      try {
        localStorage.removeItem(A.KEY);
      } catch (e) {
      }
      try {
        A.idb("del");
      } catch (e) {
      }
    }
    if (A) {
      A.save = function(t) {
        A.set(t);
        hasToken = !!t;
        startPush();
        proxy.set(K_TOKEN, t || "").then(wipeWeb).catch(function() {
          try {
            localStorage.setItem(A.KEY, t);
          } catch (e) {
          }
        });
      };
      A.forget = function(dead) {
        if (!dead) pushOff();
        A.set("");
        hasToken = false;
        pushOn = false;
        wipeWeb();
        return proxy.remove(K_TOKEN).catch(noop);
      };
      A.restore = async function() {
        await gate();
        var cur = A.get();
        if (cur) {
          A.save(cur);
          return cur;
        }
        try {
          var t = await proxy.get(K_TOKEN);
          if (t) {
            A.set(String(t));
            hasToken = true;
            startPush();
          }
        } catch (e) {
        }
        return A.get();
      };
    }
    App.addListener("appStateChange", function(st) {
      if (authBusy) return;
      if (!st.isActive) {
        if (!locked && lockActive()) {
          pausedAt = Date.now();
          showLock(false);
        }
      } else if (pausedAt) {
        var away = (Date.now() - pausedAt) / 1e3;
        pausedAt = 0;
        if (away >= lockAfter) {
          locked = true;
          unlock();
        } else {
          hideLock();
          liveRefresh();
        }
      }
    });
    App.addListener("backButton", function(ev) {
      if (locked) {
        App.minimizeApp();
        return;
      }
      if (d.querySelector(".sheet-backdrop:not([hidden])")) {
        d.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }
      var h = w.location.hash || "";
      if (h === "" || h === "#/" || h === "#/home") {
        App.minimizeApp();
        return;
      }
      if (ev && ev.canGoBack) {
        w.history.back();
        return;
      }
      if (w.PBRouter && w.PBRouter.go) w.PBRouter.go("home");
      else App.minimizeApp();
    });
    function paintBar() {
      var m = d.querySelector('meta[name="theme-color"]');
      var c = m && m.getAttribute("content") || "#0b1020";
      var n = parseInt(c.replace("#", "").slice(0, 6), 16) || 0;
      var lum = ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1e3;
      StatusBar.setStyle({ style: lum > 150 ? Style.Light : Style.Dark }).catch(noop);
      StatusBar.setBackgroundColor({ color: c }).catch(noop);
    }
    paintBar();
    (function() {
      var m = d.querySelector('meta[name="theme-color"]');
      if (m && w.MutationObserver) new MutationObserver(paintBar).observe(m, { attributes: true, attributeFilter: ["content"] });
    })();
    var card = null;
    function opts(sel) {
      return [[0, "\u09A4\u0996\u09A8\u0987"], [60, "\u09E7 \u09AE\u09BF\u09A8\u09BF\u099F \u09AA\u09B0"], [300, "\u09EB \u09AE\u09BF\u09A8\u09BF\u099F \u09AA\u09B0"]].map(function(o) {
        return '<option value="' + o[0] + '"' + (o[0] === lockAfter ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("");
    }
    function buildCard() {
      card = d.createElement("div");
      card.id = "pbLockCard";
      card.className = "panel";
      card.style.marginTop = "10px";
      card.innerHTML = '<h3>\u{1F512} \u0985\u09CD\u09AF\u09BE\u09AA \u09B2\u0995 (\u09B6\u09C1\u09A7\u09C1 \u098F\u0987 \u09AB\u09CB\u09A8)</h3><label><input type="checkbox" id="pbLockOn"> <span>\u0985\u09CD\u09AF\u09BE\u09AA \u0996\u09C1\u09B2\u09A4\u09C7 \u0986\u0999\u09C1\u09B2\u09C7\u09B0 \u099B\u09BE\u09AA / \u09AB\u09C7\u09B8 / \u09AB\u09CB\u09A8\u09C7\u09B0 \u09B2\u0995 \u09B2\u09BE\u0997\u09AC\u09C7</span></label><label><span>\u09AC\u09CD\u09AF\u09BE\u0995\u0997\u09CD\u09B0\u09BE\u0989\u09A8\u09CD\u09A1 \u09A5\u09C7\u0995\u09C7 \u09AB\u09BF\u09B0\u09B2\u09C7 \u09B2\u0995</span><select id="pbLockAfter">' + opts() + '</select></label><p class="n" id="pbLockNote"></p>';
      var on = card.querySelector("#pbLockOn"), sel = card.querySelector("#pbLockAfter");
      on.addEventListener("change", async function() {
        var want = on.checked;
        on.disabled = true;
        try {
          await prompt();
          lockOff = !want;
          await proxy.set(K_OFF, lockOff ? "1" : "0");
        } catch (e) {
        }
        on.disabled = false;
        syncCard();
      });
      sel.addEventListener("change", function() {
        lockAfter = Number(sel.value) || 0;
        proxy.set(K_AFTER, String(lockAfter)).catch(noop);
      });
    }
    function syncCard() {
      var on = card.querySelector("#pbLockOn"), note = card.querySelector("#pbLockNote");
      on.checked = !lockOff && secureReady;
      on.disabled = !secureReady;
      card.querySelector("#pbLockAfter").disabled = lockOff || !secureReady;
      note.textContent = secureReady ? '\u099A\u09BE\u09B2\u09C1/\u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09A4\u09C7 \u0986\u0997\u09C7 \u09AF\u09BE\u099A\u09BE\u0987 \u09B2\u09BE\u0997\u09C7\u0964 \u098F\u099F\u09BE \u09B6\u09C1\u09A7\u09C1 \u098F\u0987 \u09AB\u09CB\u09A8\u09C7 \u0985\u09CD\u09AF\u09BE\u09AA \u0996\u09CB\u09B2\u09BE \u0986\u099F\u0995\u09BE\u09AF\u09BC; \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u099F\u09CB\u0995\u09C7\u09A8 \u09AC\u09A6\u09B2\u09BE\u09AF\u09BC \u09A8\u09BE \u2014 \u09AB\u09CB\u09A8 \u09B9\u09BE\u09B0\u09BE\u09B2\u09C7 "\u09B8\u09AC \u09A1\u09BF\u09AD\u09BE\u0987\u09B8 \u09B2\u0997\u0986\u0989\u099F" \u09A6\u09BF\u09A8\u0964' : "\u098F\u0987 \u09AB\u09CB\u09A8\u09C7 \u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8 \u09B2\u0995 \u09AC\u09BE \u0986\u0999\u09C1\u09B2\u09C7\u09B0 \u099B\u09BE\u09AA \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964 \u09AB\u09CB\u09A8\u09C7\u09B0 \u09B8\u09C7\u099F\u09BF\u0982\u09B8\u09C7 \u0986\u0997\u09C7 \u09B8\u09C7\u099F \u0995\u09B0\u09C1\u09A8, \u09A4\u09BE\u09B0\u09AA\u09B0 \u098F\u0996\u09BE\u09A8\u09C7 \u099A\u09BE\u09B2\u09C1 \u09B9\u09AC\u09C7\u0964";
    }
    setInterval(function() {
      var slot = d.getElementById("appLockSlot");
      if (!slot) return;
      if (!card) buildCard();
      if (card.parentNode !== slot) {
        slot.appendChild(card);
        syncCard();
      }
    }, 800);
    var pushBound = false, pushOn = false, pushTok = "", pushFails = 0;
    var ROUTE = { "new": "orders", done: "orders", fund: "wallet", refund: "refund", ticket: "tickets", alert: "home" };
    function pushReg(tok, off) {
      if (!tok || !A || !A.get() || !w.PBApi) return;
      return w.PBApi.call("admin_push_register", { fcm: tok, dev: "android", off: !!off });
    }
    function pushToast(msg, err) {
      try {
        if (w.PBUi) w.PBUi.toast(msg, !!err);
      } catch (e) {
      }
    }
    function pushOff() {
      if (pushTok) {
        var p = pushReg(pushTok, true);
        if (p && p.catch) p.catch(noop);
      }
    }
    function liveRefresh() {
      if (locked || !A || !A.get()) return;
      var cur = "";
      try {
        cur = w.PBRouter && w.PBRouter.current() || "";
      } catch (e) {
      }
      try {
        if (w.PBRouter && w.PBRouter.refresh) w.PBRouter.refresh();
      } catch (e) {
      }
      try {
        if (w.PBTasks) w.PBTasks.load(true);
      } catch (e) {
      }
      try {
        if (w.PBTickets) {
          w.PBTickets.loadSummary(true);
          if (cur === "tickets" && !w.PBTickets.state.curId) w.PBTickets.load(true);
        }
      } catch (e) {
      }
      try {
        if (cur === "home" && w.PBHome) w.PBHome.load(true);
      } catch (e) {
      }
      try {
        if (cur === "orders" && typeof w.loadOrders === "function") w.loadOrders();
      } catch (e) {
      }
      try {
        if (typeof w.loadAdminAlerts === "function") w.loadAdminAlerts();
      } catch (e) {
      }
    }
    async function bindPush() {
      if (pushBound) return;
      pushBound = true;
      await PushNotifications.addListener("registration", function(t) {
        pushTok = t && t.value || "";
        var p = pushReg(pushTok);
        if (!p) return;
        p.then(function(r) {
          if (r && r.ok) {
            var seen = "";
            try {
              seen = localStorage.getItem("pb_push_ok") || "";
              localStorage.setItem("pb_push_ok", "1");
            } catch (e) {
            }
            if (!seen) pushToast("\u{1F514} \u09AA\u09C1\u09B6 \u09A8\u09CB\u099F\u09BF\u09AB\u09BF\u0995\u09C7\u09B6\u09A8 \u099A\u09BE\u09B2\u09C1 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7");
          } else pushToast("\u26A0 \u09AA\u09C1\u09B6 \u09A8\u09BF\u09AC\u09A8\u09CD\u09A7\u09A8 \u09B9\u09AF\u09BC\u09A8\u09BF: " + (r && (r.error || r.message) || "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 \u0989\u09A4\u09CD\u09A4\u09B0 \u09AD\u09C1\u09B2 \u2014 Code.gs \u09A8\u09A4\u09C1\u09A8 \u09AD\u09BE\u09B0\u09CD\u09B8\u09A8\u09C7 \u09A1\u09BF\u09AA\u09CD\u09B2\u09AF\u09BC \u0995\u09B0\u09C7\u099B\u09C7\u09A8?"), true);
        }).catch(function() {
          pushToast("\u26A0 \u09AA\u09C1\u09B6 \u09A8\u09BF\u09AC\u09A8\u09CD\u09A7\u09A8: \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09AA\u09CC\u0981\u099B\u09BE\u09AF\u09BC\u09A8\u09BF", true);
        });
      });
      await PushNotifications.addListener("registrationError", function(e) {
        pushToast("\u26A0 \u09AA\u09C1\u09B6 \u09A4\u09CD\u09B0\u09C1\u099F\u09BF (FCM): " + (e && e.error || "google-services.json \u09A0\u09BF\u0995 \u0986\u099B\u09C7?"), true);
      });
      await PushNotifications.addListener("pushNotificationReceived", function(n) {
        var t = (n && n.title || "") + (n && n.body ? " \u2014 " + String(n.body).split("\n")[0] : "");
        if (t && w.PBUi) w.PBUi.toast(t.substring(0, 140));
        liveRefresh();
      });
      await PushNotifications.addListener("pushNotificationActionPerformed", function(a) {
        var k = (a && a.notification && a.notification.data || {}).kind || "";
        gate().then(function() {
          liveRefresh();
          var r = ROUTE[k];
          if (r && w.PBRouter && w.PBRouter.go) w.PBRouter.go(r);
        });
      });
      try {
        await PushNotifications.createChannel({ id: "orders", name: "\u0985\u09B0\u09CD\u09A1\u09BE\u09B0, \u09AB\u09BE\u09A8\u09CD\u09A1 \u0993 \u099F\u09BF\u0995\u09BF\u099F", description: "\u09A8\u09A4\u09C1\u09A8 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0, \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0, \u09AB\u09BE\u09A8\u09CD\u09A1 \u0985\u09CD\u09AF\u09BE\u09A1", importance: 5, visibility: 1, vibration: true });
      } catch (e) {
      }
    }
    async function startPush() {
      if (pushOn || locked || !A || !A.get()) return;
      pushOn = true;
      try {
        var seen0 = "";
        try {
          seen0 = localStorage.getItem("pb_push_ok") || "";
        } catch (e0) {
        }
        if (!seen0) pushToast("\u{1F514} \u09AA\u09C1\u09B6 \u099A\u09BE\u09B2\u09C1 \u0995\u09B0\u09BE \u09B9\u099A\u09CD\u099B\u09C7\u2026");
        await bindPush();
        var p = await PushNotifications.checkPermissions();
        if (p.receive !== "granted") p = await PushNotifications.requestPermissions();
        if (p.receive === "granted") await PushNotifications.register();
        else if (w.PBUi) w.PBUi.toast("\u09A8\u09CB\u099F\u09BF\u09AB\u09BF\u0995\u09C7\u09B6\u09A8 \u09AC\u09A8\u09CD\u09A7 \u2014 \u09AB\u09CB\u09A8\u09C7\u09B0 \u09B8\u09C7\u099F\u09BF\u0982\u09B8\u09C7 \u098F\u0987 \u0985\u09CD\u09AF\u09BE\u09AA\u09C7\u09B0 \u09A8\u09CB\u099F\u09BF\u09AB\u09BF\u0995\u09C7\u09B6\u09A8 \u099A\u09BE\u09B2\u09C1 \u0995\u09B0\u09C1\u09A8", true);
      } catch (e) {
        pushOn = false;
        pushFails++;
        if (pushFails === 1) pushToast("\u26A0 \u09AA\u09C1\u09B6 \u099A\u09BE\u09B2\u09C1 \u09B9\u09AF\u09BC\u09A8\u09BF: " + String(e && (e.message || e.code) || e).substring(0, 100) + " \u2014 \u09A8\u09A4\u09C1\u09A8 APK \u0987\u09A8\u09B8\u09CD\u099F\u09B2 \u0995\u09B0\u09C7\u099B\u09C7\u09A8?", true);
      }
    }
    w.PBPushDiag = { on: function() {
      return pushOn;
    }, tok: function() {
      return pushTok;
    }, fails: function() {
      return pushFails;
    } };
    (function() {
      var iv = setInterval(function() {
        if (pushOn || pushFails >= 3) clearInterval(iv);
        else startPush();
      }, 4e3);
    })();
    (async function init() {
      try {
        lockOff = await proxy.get(K_OFF) === "1";
      } catch (e) {
      }
      try {
        var a = await proxy.get(K_AFTER);
        if (a !== null && a !== void 0 && !isNaN(Number(a))) lockAfter = Number(a);
      } catch (e) {
      }
      try {
        hasToken = hasToken || !!await proxy.get(K_TOKEN);
      } catch (e) {
      }
      try {
        var info = await proxy2.checkBiometry();
        secureReady = !!(info.isAvailable || info.deviceIsSecure);
      } catch (e) {
        secureReady = false;
      }
      if (card) syncCard();
      if (lockActive()) {
        showLock(false);
        SplashScreen.hide().catch(noop);
        await unlock();
      } else {
        release();
        SplashScreen.hide().catch(noop);
      }
    })();
    w.PBNative = { isNative: true, platform: Capacitor.getPlatform(), isLocked: function() {
      return locked;
    } };
  })();
})();
/*! Bundled license information:

@capacitor/core/dist/index.js:
  (*! Capacitor: https://capacitorjs.com/ - MIT License *)
*/
