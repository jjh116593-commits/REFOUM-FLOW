import Foundation

enum ConnectFailure: String, Error {
    case address = "현황판 주소만 입력하세요. 포트 번호가 있다면 함께 입력해 주세요."
    case insecure = "병원 서버는 https://로 시작하는 주소를 사용하세요."
    case trust = "이 Mac이 서버 인증서를 확인할 수 없습니다. 관리자에게 서버 주소와 인증서 설정을 확인해 주세요."
    case offline = "서버에 연결하지 못했습니다. 병원 네트워크와 서버 주소를 확인하세요."
    case wrongApp = "FLOW 직원용 서버를 확인할 수 없습니다. 현황판 주소와 서버 상태를 확인하세요."
    case unsupported = "FLOW v1.9.181 이상이 필요합니다. 서버 버전을 확인하세요."

    static func classify(_ error: Error) -> Self {
        let e = error as NSError
        if e.domain == NSURLErrorDomain && (-1206 ... -1200).contains(e.code) { return .trust }
        return .offline
    }
}

struct Endpoint: Equatable {
    let root: URL
    var display: String { String(root.absoluteString.dropLast()) }
    init(_ text: String) throws {
        let s = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty, s.count <= 300, !s.contains("\\"),
              s.rangeOfCharacter(from: .whitespacesAndNewlines) == nil, !s.contains("%"),
              s.rangeOfCharacter(from: .controlCharacters) == nil else { throw ConnectFailure.address }
        let normalized = s.contains("://") ? s : "https://" + s
        guard var c = URLComponents(string: normalized), let host = c.host?.lowercased(),
              !host.isEmpty, c.user == nil, c.password == nil,
              !normalized.hasPrefix("//"), !normalized.trimmingCharacters(in: CharacterSet(charactersIn: "/")).hasSuffix(":"),
              c.path == "/" || c.path == "", c.query == nil, c.fragment == nil,
              (1...65535).contains(c.port ?? 443), let scheme = c.scheme?.lowercased()
        else { throw ConnectFailure.address }
        let local = ["localhost", "127.0.0.1", "[::1]", "::1"].contains(host)
        guard scheme == "https" || (scheme == "http" && local) else { throw ConnectFailure.insecure }
        c.path = "/"; c.scheme = scheme; c.host = host
        guard let origin = c.url, origin.host != nil else { throw ConnectFailure.address }
        root = origin
    }

    func owns(_ u: URL) -> Bool {
        let standard = root.scheme == "https" ? 443 : 80
        return u.user == nil && u.password == nil && u.scheme?.lowercased() == root.scheme &&
            u.host?.lowercased() == root.host?.lowercased() && (u.port ?? standard) == (root.port ?? standard)
    }
    func config(_ data: Data) throws -> String {
        guard data.count < 65536, let body = try? JSONSerialization.jsonObject(with: data) as? [String:Any],
              body["mode"] as? String == "local-secure", body["fix67QuickWork"] as? Bool == true,
              let version = body["version"] as? String,
              version.range(of: #"^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,5}$"#, options: .regularExpression) != nil
        else { throw ConnectFailure.wrongApp }
        guard version.compare("1.9.181", options: .numeric) != .orderedAscending else { throw ConnectFailure.unsupported }
        return version
    }
}

// Do not silently redirect the chosen hospital address or override macOS trust decisions.
final class RejectRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
final class Probe {
    private let session: URLSession
    init() {
        let c = URLSessionConfiguration.ephemeral
        c.httpShouldSetCookies = false; c.urlCredentialStorage = nil; c.httpCookieStorage = nil
        c.timeoutIntervalForRequest = 9; c.timeoutIntervalForResource = 14
        session = URLSession(configuration: c, delegate: RejectRedirects(), delegateQueue: nil)
    }
    deinit { session.invalidateAndCancel() }
    func run(_ server: Endpoint, completion: @escaping (Result<String,ConnectFailure>) -> Void) -> URLSessionDataTask {
        let url = server.root.appendingPathComponent("api/config")
        let task = session.dataTask(with: URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)) { data, response, error in
            let result: Result<String,ConnectFailure>
            if let e = error { result = .failure(.classify(e)) }
            else if let http = response as? HTTPURLResponse, http.statusCode == 200, http.url == url, let data = data {
                do { result = .success(try server.config(data)) }
                catch { result = .failure(error as? ConnectFailure ?? .wrongApp) }
            } else { result = .failure(.wrongApp) }
            DispatchQueue.main.async { completion(result) }
        }
        task.resume()
        return task
    }
}
