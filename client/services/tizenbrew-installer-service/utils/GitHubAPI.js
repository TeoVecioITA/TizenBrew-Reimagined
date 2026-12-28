const request = require('./HttpClient.js');
const { classifyDownloadError, classifyGitHubStatus } = require('./InstallerError.js');

function fetchLatestRelease(repo) {
    const url = `https://api.github.com/repos/${repo}/releases/latest`;
    return request(url, 15000)
        .then(response => {
            if (!response.ok) throw classifyGitHubStatus(response.status, response.statusText, repo);
            return response.json();
        })
        .catch(error => {
            throw classifyDownloadError(error, { repo });
        });
}

module.exports = {
    fetchLatestRelease
};
