// Shared by index.html and post.html.

// Every post is listed in posts.json, newest first.
// To publish a post: add its Markdown file to posts/ and add an entry to posts.json.
async function loadPosts() {
    const response = await fetch('posts.json');
    if (!response.ok) throw new Error('posts.json could not be loaded');
    return response.json();
}

// Dates are written as YYYY-MM-DD and shown as written, whatever the reader's time zone.
function formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC'
    });
}

function toRoman(n) {
    const numerals = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
        [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let out = '';
    for (const [value, letters] of numerals) {
        while (n >= value) { out += letters; n -= value; }
    }
    return out;
}
