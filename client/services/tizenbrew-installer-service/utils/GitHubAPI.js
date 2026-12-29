const request = require('./HttpClient.js');
const { classifyDownloadError, classifyGitHubStatus } = require('./InstallerError.js');

const fetchLatestRelease = repo => fetchFromRepo(repo, 'releases/latest');
const fetchRelease = (repo, tag) => fetchFromRepo(repo, `releases/tags/${encodeURIComponent(tag)}`);
const fetchReleases = repo => fetchFromRepo(repo, 'releases?per_page=15');

function fetchFromRepo(repo, path) {
    return request(`https://api.github.com/repos/${repo}/${path}`, 15000)
        .then(response => {
            if (!response.ok) throw classifyGitHubStatus(response.status, response.statusText, repo);
            return response.json();
        })
        .catch(error => {
            throw classifyDownloadError(error, { repo });
        });
}

module.exports = {
    fetchLatestRelease,
    fetchRelease,
    fetchReleases
};
